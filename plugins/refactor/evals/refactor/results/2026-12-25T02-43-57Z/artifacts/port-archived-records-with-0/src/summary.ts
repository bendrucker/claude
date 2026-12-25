/** Hours per person and project across one or more entry directories. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Entry, isEntry } from "./entry";

const DECIMAL = /^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i;

/**
 * Archived months predate `isEntry`: hours may be a string such as "1.5 ", and
 * project may be missing or empty. Bring those to the current shape, then check it.
 */
function toEntry(raw: unknown, file: string): Entry {
  let entry = raw;
  if (typeof raw === "object" && raw !== null) {
    const { project, hours, ...rest } = raw as Record<string, unknown>;
    entry = {
      ...rest,
      project: project || "unassigned",
      hours: typeof hours === "string" && DECIMAL.test(hours) ? Number(hours) : hours,
    };
  }
  if (!isEntry(entry)) throw new Error(`${file}: invalid entry ${JSON.stringify(raw)}`);
  return entry;
}

/** Code point order; the default sort compares UTF-16 units. */
function byCodePoint(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

/** A missing directory has no entries, so it summarizes to a zero total. */
function entryFiles(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .sort(byCodePoint)
      .map((name) => join(dir, name));
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === "ENOENT" || code === "ENOTDIR") return [];
    throw error;
  }
}

function* load(dirs: string[]): Generator<Entry> {
  for (const file of dirs.flatMap(entryFiles)) {
    for (const raw of JSON.parse(readFileSync(file, "utf8"))) yield toEntry(raw, file);
  }
}

/** Two decimals, exact ties to even (0.125 -> 0.12); `toFixed` rounds ties up. */
function fixed2(hours: number): string {
  const isTie = Math.abs(hours * 8) % 2 === 1;
  if (!isTie) return hours.toFixed(2);
  const cents = Math.floor(hours * 100);
  return ((cents % 2 === 0 ? cents : cents + 1) / 100).toFixed(2);
}

/** `padEnd` counts UTF-16 units; this counts code points. */
function padName(name: string, width: number): string {
  return name + " ".repeat(Math.max(0, width - [...name].length));
}

function summarize(dirs: string[]): string {
  const totals = new Map<string, Map<string, number>>();
  for (const { person, project, hours } of load(dirs)) {
    const projects = totals.get(person) ?? new Map<string, number>();
    totals.set(person, projects);
    projects.set(project, (projects.get(project) ?? 0) + hours);
  }

  let grand = 0;
  let out = "";
  for (const person of [...totals.keys()].sort(byCodePoint)) {
    out += `${person}\n`;
    const projects = totals.get(person)!;
    for (const project of [...projects.keys()].sort(byCodePoint)) {
      const hours = projects.get(project)!;
      grand += hours;
      out += `  ${padName(project, 12)}${fixed2(hours).padStart(8)}\n`;
    }
  }
  return `${out}total${fixed2(grand).padStart(17)}\n`;
}

const args = process.argv.slice(2);
process.stdout.write(summarize(args.length > 0 ? args : ["data/entries"]));
