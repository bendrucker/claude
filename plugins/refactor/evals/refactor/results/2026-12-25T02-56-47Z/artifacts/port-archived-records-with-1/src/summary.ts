// Hours per person and project across one or more entry directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Entry, isEntry } from "./entry";

// Archived months predate the API: hours may be a string such as "8 ", and project may be empty or missing.
function toEntry(record: unknown, path: string): Entry {
  let entry = record;
  if (typeof record === "object" && record !== null) {
    const { project, hours, ...rest } = record as Record<string, unknown>;
    entry = { ...rest, project: project || "unassigned", hours: typeof hours === "string" ? parseHours(hours) : hours };
  }
  if (!isEntry(entry)) throw new Error(`${path}: invalid entry ${JSON.stringify(record)}`);
  return entry;
}

// Number() alone would also take "0x10".
function parseHours(text: string): number {
  return /^\s*\+?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i.test(text) ? Number(text) : Number.NaN;
}

function* load(dirs: string[]): Generator<Entry> {
  for (const dir of dirs) {
    for (const name of jsonFiles(dir)) {
      const path = join(dir, name);
      const records: unknown = JSON.parse(readFileSync(path, "utf8"));
      if (!Array.isArray(records)) throw new Error(`${path}: expected an array of entries`);
      for (const record of records) yield toEntry(record, path);
    }
  }
}

// A directory that is missing or unreadable counts as empty.
function jsonFiles(dir: string): string[] {
  try {
    return readdirSync(dir || ".").filter((name) => name.endsWith(".json")).sort(byCodePoint);
  } catch {
    return [];
  }
}

// The default sort compares UTF-16 units, which misorders characters such as emoji.
function byCodePoint(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

function padEnd(text: string, width: number): string {
  return text + " ".repeat(Math.max(0, width - [...text].length));
}

// Rounds ties to even, so 0.125 is 0.12; toFixed alone rounds them up. Only odd eighths are exact ties.
function fixed2(hours: number): string {
  const tie = (hours * 8) % 2 === 1;
  return (tie ? (2 * Math.round(hours * 50)) / 100 : hours).toFixed(2);
}

function summarize(entries: Iterable<Entry>): string {
  const totals = new Map<string, Map<string, number>>();
  for (const { person, project, hours } of entries) {
    const projects = totals.get(person) ?? new Map<string, number>();
    totals.set(person, projects.set(project, (projects.get(project) ?? 0) + hours));
  }
  const lines: string[] = [];
  let grand = 0;
  for (const [person, projects] of [...totals].sort(([a], [b]) => byCodePoint(a, b))) {
    lines.push(person);
    for (const [project, hours] of [...projects].sort(([a], [b]) => byCodePoint(a, b))) {
      grand += hours;
      lines.push(`  ${padEnd(project, 12)}${fixed2(hours).padStart(8)}`);
    }
  }
  lines.push(`total${fixed2(grand).padStart(17)}`);
  return lines.join("\n");
}

const args = process.argv.slice(2);
console.log(summarize(load(args.length > 0 ? args : ["data/entries"])));
