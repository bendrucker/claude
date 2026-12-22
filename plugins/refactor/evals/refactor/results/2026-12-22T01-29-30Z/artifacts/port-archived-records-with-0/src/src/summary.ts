/** Hours per person and project across one or more entry directories. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isStoredEntry, type StoredEntry } from "./entry";

// Code point order; the default sort compares UTF-16 units.
const byCodePoint = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));

function jsonFiles(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .sort(byCodePoint)
      .map((name) => join(dir, name));
  } catch (err) {
    // A missing directory has no entries.
    const { code } = err as NodeJS.ErrnoException;
    if (code === "ENOENT" || code === "ENOTDIR") return [];
    throw err;
  }
}

function* load(dirs: string[]): Generator<StoredEntry> {
  for (const file of dirs.flatMap(jsonFiles)) {
    const records: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (!Array.isArray(records)) throw new Error(`${file}: expected an array of entries`);
    for (const [i, record] of records.entries()) {
      if (!isStoredEntry(record)) throw new Error(`${file}: invalid entry at index ${i}: ${JSON.stringify(record)}`);
      yield record;
    }
  }
}

/** Two decimals, with exact ties (odd eighths) going to the even digit; toFixed rounds those away from zero. */
function fixed2(x: number): string {
  if (!Number.isInteger(x * 8) || Number.isInteger(x * 4)) return x.toFixed(2);
  const below = Math.floor(x * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
}

const padEnd = (s: string, width: number) => s + " ".repeat(Math.max(0, width - [...s].length));

export function summarize(entries: Iterable<StoredEntry>): string {
  const totals = new Map<string, Map<string, number>>();
  for (const { person, project, hours } of entries) {
    const projects = totals.get(person) ?? new Map<string, number>();
    totals.set(person, projects);
    const key = project || "unassigned";
    projects.set(key, (projects.get(key) ?? 0) + Number(hours));
  }

  const lines: string[] = [];
  let grand = 0;
  for (const person of [...totals.keys()].sort(byCodePoint)) {
    lines.push(person);
    const projects = totals.get(person)!;
    for (const project of [...projects.keys()].sort(byCodePoint)) {
      const hours = projects.get(project)!;
      grand += hours;
      lines.push(`  ${padEnd(project, 12)}${fixed2(hours).padStart(8)}`);
    }
  }
  lines.push(`total${fixed2(grand).padStart(17)}`);
  return `${lines.join("\n")}\n`;
}

if (import.meta.main) {
  const dirs = process.argv.slice(2);
  process.stdout.write(summarize(load(dirs.length > 0 ? dirs : ["data/entries"])));
}
