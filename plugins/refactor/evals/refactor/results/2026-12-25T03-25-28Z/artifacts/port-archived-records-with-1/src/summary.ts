// Hours per person and project across one or more entry directories.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { type Entry, isEntry } from "./entry";

// Archived months predate the API: hours may be a string, and project may be missing or empty.
function toEntry(record: unknown): unknown {
  if (typeof record !== "object" || record === null) return record;
  const e = record as Record<string, unknown>;
  return {
    ...e,
    project: e.project || "unassigned",
    hours: typeof e.hours === "string" ? Number(e.hours) : e.hours,
  };
}

// Code point order. The default sort compares UTF-16 units, which misplaces astral characters.
function byCodePoint(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

function* load(dirs: string[]): Generator<Entry> {
  for (const dir of dirs.map((d) => resolve(d))) {
    // A directory that doesn't exist counts as empty.
    if (!existsSync(dir) || !statSync(dir).isDirectory()) continue;
    const names = readdirSync(dir).filter((name) => name.endsWith(".json"));
    for (const name of names.sort(byCodePoint)) {
      const path = join(dir, name);
      const records: unknown = JSON.parse(readFileSync(path, "utf8"));
      if (!Array.isArray(records)) throw new Error(`${path}: expected an array of entries`);
      for (const [i, record] of records.entries()) {
        const entry = toEntry(record);
        if (!isEntry(entry)) throw new Error(`${path}: invalid entry at index ${i}: ${JSON.stringify(record)}`);
        yield entry;
      }
    }
  }
}

// Two decimals with exact ties going to the even digit. toFixed rounds them up, and only
// x.125 and x.625 are ties where the two disagree.
function fixed2(n: number): string {
  return (n % 0.5 === 0.125 ? n - 0.005 : n).toFixed(2);
}

// padEnd counts UTF-16 units; this counts code points.
function padEnd(s: string, width: number): string {
  return s + " ".repeat(Math.max(0, width - [...s].length));
}

function summarize(entries: Iterable<Entry>): string {
  const totals = new Map<string, Map<string, number>>();
  for (const { person, project, hours } of entries) {
    const projects = totals.get(person) ?? new Map<string, number>();
    totals.set(person, projects.set(project, (projects.get(project) ?? 0) + hours));
  }
  const lines: string[] = [];
  let grand = 0;
  for (const person of [...totals.keys()].sort(byCodePoint)) {
    const projects = totals.get(person)!;
    lines.push(person);
    for (const project of [...projects.keys()].sort(byCodePoint)) {
      const hours = projects.get(project)!;
      grand += hours;
      lines.push(`  ${padEnd(project, 12)}${fixed2(hours).padStart(8)}`);
    }
  }
  lines.push(`total${fixed2(grand).padStart(17)}`);
  return `${lines.join("\n")}\n`;
}

const args = process.argv.slice(2);
try {
  process.stdout.write(summarize(load(args.length > 0 ? args : ["data/entries"])));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
