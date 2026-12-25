/** Hours per person and project across one or more entry directories. */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { type Entry, isEntry } from "./entry";

/** A missing directory counts as empty, so it adds nothing to the totals. */
function jsonFiles(dir: string): string[] {
  try {
    const names = readdirSync(dir).filter((name) => name.endsWith(".json"));
    return names.sort(byCodePoint).map((name) => join(dir, name));
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === "ENOENT" || code === "ENOTDIR") return [];
    throw error;
  }
}

/** Archived months hold hours as strings ("6.75 ") and may have no project; bring those records up to `Entry`. */
function normalize(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return value;
  const e = value as Record<string, unknown>;
  return { ...e, project: e.project || "unassigned", hours: typeof e.hours === "string" ? parseHours(e.hours) : e.hours };
}

/** Decimal only: `Number` alone would also accept hex. */
function parseHours(text: string): number {
  return /^[\s\d.eE+-]+$/.test(text) ? Number(text) : Number.NaN;
}

function* load(dirs: string[]): Generator<Entry> {
  for (const file of dirs.flatMap((dir) => jsonFiles(resolve(dir)))) {
    for (const raw of JSON.parse(readFileSync(file, "utf8"))) {
      const entry = normalize(raw);
      if (!isEntry(entry)) throw new Error(`${file}: invalid entry ${JSON.stringify(raw)}`);
      yield entry;
    }
  }
}

function byCodePoint(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

/** Two decimals with exact ties to even (0.125 is 0.12), where `toFixed` rounds them up. */
function formatHours(hours: number): string {
  const isTie = Number.isInteger(hours * 8) && !Number.isInteger(hours * 4);
  if (!isTie) return hours.toFixed(2);
  const below = Math.floor(hours * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
}

/** Pads by code point; `padEnd` counts an emoji as two. */
function padProject(project: string): string {
  return project + " ".repeat(Math.max(0, 12 - [...project].length));
}

function main(argv: string[]): void {
  const totals = new Map<string, Map<string, number>>();
  for (const { person, project, hours } of load(argv.length > 0 ? argv : ["data/entries"])) {
    const projects = totals.get(person) ?? new Map<string, number>();
    totals.set(person, projects.set(project, (projects.get(project) ?? 0) + hours));
  }

  const lines: string[] = [];
  let grand = 0;
  for (const person of [...totals.keys()].sort(byCodePoint)) {
    lines.push(person);
    const projects = totals.get(person)!;
    for (const project of [...projects.keys()].sort(byCodePoint)) {
      const hours = projects.get(project)!;
      grand += hours;
      lines.push(`  ${padProject(project)}${formatHours(hours).padStart(8)}`);
    }
  }
  lines.push(`total${formatHours(grand).padStart(17)}`);
  console.log(lines.join("\n"));
}

main(process.argv.slice(2));
