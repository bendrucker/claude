// Hours per person and project across one or more entry directories.
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { type Entry, isEntry } from "./entry";

/** Code point order; the default sort compares UTF-16 units. */
const byCodePoint = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));

function jsonFiles(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .sort(byCodePoint)
      .map((name) => join(dir, name));
  } catch (error) {
    // A directory that does not exist has no entries.
    const { code } = error as NodeJS.ErrnoException;
    if (code === "ENOENT" || code === "ENOTDIR") return [];
    throw error;
  }
}

/**
 * Entries archived before the API existed can have hours as a string ("6.75 ")
 * and an empty or missing project. Convert those to the current shape.
 */
function upgrade(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return value;
  const e = value as Record<string, unknown>;
  return {
    ...e,
    project: e.project || "unassigned",
    hours: typeof e.hours === "string" ? Number(e.hours) : e.hours,
  };
}

function* load(dirs: string[]): Generator<Entry> {
  for (const dir of dirs) {
    for (const file of jsonFiles(resolve(dir))) {
      const values: unknown = JSON.parse(readFileSync(file, "utf8"));
      if (!Array.isArray(values)) throw new Error(`${file}: expected an array of entries`);
      for (const value of values) {
        const entry = upgrade(value);
        if (!isEntry(entry)) throw new Error(`${file}: invalid entry ${JSON.stringify(value)}`);
        yield entry;
      }
    }
  }
}

/** Two decimals, with exact ties (odd eighths, like 0.125) going to the even digit. */
function fixed2(n: number): string {
  if (!Number.isInteger(n * 8) || Number.isInteger(n * 4)) return n.toFixed(2);
  const cents = Math.floor(n * 100);
  return ((cents % 2 === 0 ? cents : cents + 1) / 100).toFixed(2);
}

export function summarize(dirs: string[]): string {
  const totals = new Map<string, Map<string, number>>();
  for (const { person, project, hours } of load(dirs)) {
    const projects = totals.get(person) ?? new Map<string, number>();
    totals.set(person, projects);
    projects.set(project, (projects.get(project) ?? 0) + hours);
  }

  const lines: string[] = [];
  let grand = 0;
  for (const person of [...totals.keys()].sort(byCodePoint)) {
    lines.push(person);
    const projects = totals.get(person)!;
    for (const project of [...projects.keys()].sort(byCodePoint)) {
      const hours = projects.get(project)!;
      grand += hours;
      // Pad by code points; padEnd counts UTF-16 units.
      const padding = " ".repeat(Math.max(0, 12 - [...project].length));
      lines.push(`  ${project}${padding}${fixed2(hours).padStart(8)}`);
    }
  }
  lines.push(`total${fixed2(grand).padStart(17)}`);
  return `${lines.join("\n")}\n`;
}

if (import.meta.main) {
  const dirs = process.argv.slice(2);
  process.stdout.write(summarize(dirs.length > 0 ? dirs : ["data/entries"]));
}
