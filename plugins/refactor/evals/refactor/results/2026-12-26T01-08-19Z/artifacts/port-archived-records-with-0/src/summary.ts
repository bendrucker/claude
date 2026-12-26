/** Hours per person and project across one or more entry directories. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Entry, isEntry } from "./entry";

/** Orders by code point; the default sort orders by UTF-16 unit. */
const byCodePoint = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));

/**
 * Archived months predate `isEntry`: their hours can be strings, sometimes with trailing spaces, and their project
 * can be empty or missing. Converts such a record to the current shape and leaves validation to `isEntry`.
 */
function upgrade(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return value;
  const { project, hours, ...rest } = value as Record<string, unknown>;
  return { ...rest, project: project || "unassigned", hours: typeof hours === "string" ? parseHours(hours) : hours };
}

/** Accepts decimal numbers only: `Number` alone reads "" as 0 and "0x10" as 16. */
function parseHours(text: string): number {
  const trimmed = text.trim();
  return /^[\d.e+-]+$/i.test(trimmed) ? Number(trimmed) : Number.NaN;
}

function jsonFiles(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .sort(byCodePoint)
      .map((name) => join(dir, name));
  } catch (error) {
    // A missing directory has no entries.
    const { code } = error as NodeJS.ErrnoException;
    if (code === "ENOENT" || code === "ENOTDIR") return [];
    throw error;
  }
}

function* load(dirs: string[]): Generator<Entry> {
  for (const file of dirs.flatMap(jsonFiles)) {
    const records: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (!Array.isArray(records)) throw new Error(`${file}: expected an array of entries`);
    for (const record of records) {
      const entry = upgrade(record);
      if (!isEntry(entry)) throw new Error(`${file}: invalid entry ${JSON.stringify(record)}`);
      yield entry;
    }
  }
}

/** Two decimals, with exact ties going to the even digit. Only odd eighths tie, and `toFixed` rounds those up. */
export function formatHours(hours: number): string {
  const roundsDown = (hours * 8) % 4 === 1; // .125 and .625
  return (roundsDown ? hours - 0.001 : hours).toFixed(2);
}

export function summarize(dirs: string[]): string {
  const totals = new Map<string, Map<string, number>>();
  for (const { person, project, hours } of load(dirs)) {
    const projects = totals.get(person) ?? new Map<string, number>();
    totals.set(person, projects.set(project, (projects.get(project) ?? 0) + hours));
  }

  let grand = 0;
  let out = "";
  for (const person of [...totals.keys()].sort(byCodePoint)) {
    out += `${person}\n`;
    const projects = totals.get(person)!;
    for (const project of [...projects.keys()].sort(byCodePoint)) {
      const hours = projects.get(project)!;
      grand += hours;
      const padding = " ".repeat(Math.max(0, 12 - [...project].length));
      out += `  ${project}${padding}${formatHours(hours).padStart(8)}\n`;
    }
  }
  return `${out}total${formatHours(grand).padStart(17)}\n`;
}

if (import.meta.main) {
  const dirs = process.argv.slice(2);
  try {
    process.stdout.write(summarize(dirs.length > 0 ? dirs : ["data/entries"]));
  } catch (error) {
    console.error(`summary: ${(error as Error).message}`);
    process.exitCode = 1;
  }
}
