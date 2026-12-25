// Hours per person and project across one or more entry directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Entry, isEntry } from "./entry";

// Code point order. The default sort compares UTF-16 units.
function compare(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

// A directory that is missing or unreadable contributes no files.
function jsonFiles(dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  return names
    .filter((name) => name.endsWith(".json"))
    .sort(compare)
    .map((name) => join(dir, name));
}

// Archived months store hours as strings, some with trailing spaces.
function parseHours(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return NaN;
  const text = value.trim();
  return /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(text) ? Number(text) : NaN;
}

// Archived months also have entries with a blank or missing project.
function toEntry(raw: unknown, file: string): Entry {
  const record = raw as Record<string, unknown> | null;
  const entry: unknown = {
    ...record,
    project: record?.project || "unassigned",
    hours: parseHours(record?.hours),
  };
  if (!isEntry(entry)) throw new Error(`invalid entry in ${file}: ${JSON.stringify(raw)}`);
  return entry;
}

function load(dirs: string[]): Entry[] {
  const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  return dirs.flatMap((dir) =>
    jsonFiles(dir || ".").flatMap((file) => {
      const records: unknown = JSON.parse(utf8.decode(readFileSync(file)));
      if (!Array.isArray(records)) throw new Error(`${file} is not a list of entries`);
      return records.map((record) => toEntry(record, file));
    }),
  );
}

// Two decimals with ties to even, as the existing reports were written.
// toFixed rounds ties up. Only odd eighths (.125, .375, ...) are exact ties.
function formatHours(hours: number): string {
  if (Math.abs((hours * 8) % 2) !== 1) return hours.toFixed(2);
  const below = Math.floor(hours * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
}

// padEnd counts UTF-16 units; the columns are measured in code points.
function padName(name: string): string {
  return name + " ".repeat(Math.max(0, 12 - [...name].length));
}

const argv = process.argv.slice(2);
const totals = new Map<string, Map<string, number>>();
for (const { person, project, hours } of load(argv.length ? argv : ["data/entries"])) {
  const projects = totals.get(person) ?? new Map<string, number>();
  totals.set(person, projects.set(project, (projects.get(project) ?? 0) + hours));
}

let grand = 0;
for (const [person, projects] of [...totals].sort(([a], [b]) => compare(a, b))) {
  console.log(person);
  for (const [project, hours] of [...projects].sort(([a], [b]) => compare(a, b))) {
    grand += hours;
    console.log(`  ${padName(project)}${formatHours(hours).padStart(8)}`);
  }
}
console.log(`total${formatHours(grand).padStart(17)}`);
