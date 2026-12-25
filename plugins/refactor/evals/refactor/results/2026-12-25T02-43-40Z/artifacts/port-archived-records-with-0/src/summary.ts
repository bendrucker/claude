// Hours per person and project across one or more entry directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Entry, isEntry } from "./entry";

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function jsonFiles(dir: string): string[] {
  try {
    return readdirSync(dir || ".")
      .filter((name) => name.endsWith(".json"))
      .sort(byCodePoint)
      .map((name) => join(dir, name));
  } catch (error) {
    // A missing or unreadable directory counts as empty.
    const { code } = error as NodeJS.ErrnoException;
    if (code === "ENOENT" || code === "ENOTDIR" || code === "EACCES") return [];
    throw error;
  }
}

// Archived months have hours as strings, sometimes padded with spaces.
function parseHours(text: string): number {
  const trimmed = text.trim();
  return /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(trimmed) ? Number(trimmed) : NaN;
}

// Archived months also have a blank or missing project.
function toEntry(raw: unknown, path: string): Entry {
  if (typeof raw === "object" && raw !== null) {
    const record = raw as Record<string, unknown>;
    const entry = {
      ...record,
      project: record.project || "unassigned",
      hours: typeof record.hours === "string" ? parseHours(record.hours) : record.hours,
    };
    if (isEntry(entry)) return entry;
  }
  throw new Error(`invalid entry in ${path}: ${JSON.stringify(raw)}`);
}

function* load(dirs: string[]): Generator<Entry> {
  for (const dir of dirs) {
    for (const path of jsonFiles(dir)) {
      const records: unknown = JSON.parse(decoder.decode(readFileSync(path)));
      if (!Array.isArray(records)) throw new Error(`expected a list of entries in ${path}`);
      for (const raw of records) yield toEntry(raw, path);
    }
  }
}

// The default sort compares UTF-16 units, which misorders characters outside the BMP.
function byCodePoint(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

// Two decimals with exact ties rounded to even, as the reports have always been.
// toFixed rounds ties up. The only exact ties at this precision are odd eighths.
function formatHours(hours: number): string {
  const eighths = hours * 8;
  if (!Number.isInteger(eighths) || eighths % 2 === 0) return hours.toFixed(2);
  const below = Math.floor(hours * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
}

function main(argv: string[]): void {
  const dirs = argv.length > 0 ? argv : ["data/entries"];
  const totals = new Map<string, Map<string, number>>();
  for (const { person, project, hours } of load(dirs)) {
    const projects = totals.get(person) ?? new Map<string, number>();
    totals.set(person, projects.set(project, (projects.get(project) ?? 0) + hours));
  }

  let grand = 0;
  const lines: string[] = [];
  for (const [person, projects] of [...totals].sort(([a], [b]) => byCodePoint(a, b))) {
    lines.push(person);
    for (const [project, hours] of [...projects].sort(([a], [b]) => byCodePoint(a, b))) {
      grand += hours;
      // Pad by code points; padEnd counts UTF-16 units.
      const padding = " ".repeat(Math.max(0, 12 - [...project].length));
      lines.push(`  ${project}${padding}${formatHours(hours).padStart(8)}`);
    }
  }
  lines.push(`total${formatHours(grand).padStart(17)}`);
  process.stdout.write(`${lines.join("\n")}\n`);
}

main(process.argv.slice(2));
