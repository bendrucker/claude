// Hours per person and project across one or more entry directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Entry, isEntry } from "./entry";

// Archived months store hours as strings ("1.5", "1 ") and may have a blank or
// missing project, so bring records to the current shape before checking them.
const DECIMAL = /^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?\s*$/;

function toEntry(raw: unknown): Entry | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const e = raw as Record<string, unknown>;
  const entry = {
    ...e,
    project: e.project || "unassigned",
    hours: typeof e.hours === "string" && DECIMAL.test(e.hours) ? Number(e.hours) : e.hours,
  };
  return isEntry(entry) ? entry : undefined;
}

// Code point order, which differs from the default sort outside the BMP.
function compare(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

function jsonFiles(dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch (error) {
    // A missing, unreadable, or non-directory argument contributes no entries.
    const { code } = error as NodeJS.ErrnoException;
    if (code === "ENOENT" || code === "ENOTDIR" || code === "EACCES") return [];
    throw error;
  }
  return names
    .filter((name) => name.endsWith(".json"))
    .sort(compare)
    .map((name) => join(dir, name));
}

function* load(dirs: string[]): Generator<Entry> {
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  for (const dir of dirs) {
    for (const path of jsonFiles(dir || ".")) {
      const records: unknown = JSON.parse(decoder.decode(readFileSync(path)));
      if (!Array.isArray(records)) throw new Error(`${path}: expected an array of entries`);
      for (const [index, raw] of records.entries()) {
        const entry = toEntry(raw);
        if (!entry) throw new Error(`${path}: invalid entry at index ${index}: ${JSON.stringify(raw)}`);
        yield entry;
      }
    }
  }
}

// Two decimals with ties going to even. toFixed rounds ties up, and the only
// doubles exactly halfway between two hundredths are odd multiples of 1/8.
function hundredths(value: number): string {
  // toFixed switches to exponent notation here. Every such double is an integer.
  if (value >= 1e21) return `${BigInt(value)}.00`;
  const tie = Number.isInteger(value * 8) && !Number.isInteger(value * 4);
  if (!tie) return value.toFixed(2);
  const below = Math.floor(value * 100);
  return ((below + (below % 2)) / 100).toFixed(2);
}

function main(argv: string[]): void {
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
      const padding = " ".repeat(Math.max(0, 12 - [...project].length));
      console.log(`  ${project}${padding}${hundredths(hours).padStart(8)}`);
    }
  }
  console.log(`total${hundredths(grand).padStart(17)}`);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(`summary: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
