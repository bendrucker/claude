// Hours per person and project across one or more entry directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Entry, isEntry } from "./entry";

// A directory that is missing or unreadable counts as empty.
function jsonFiles(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .sort(byCodePoint)
      .map((name) => join(dir, name));
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === "ENOENT" || code === "ENOTDIR" || code === "EACCES" || code === "EPERM") return [];
    throw error;
  }
}

// Archived months store hours as strings, some with trailing spaces.
// Number() alone would also take "" as 0 and accept hex, so match decimals first.
function parseHours(hours: unknown): unknown {
  if (typeof hours === "boolean") return Number(hours);
  if (typeof hours !== "string") return hours;
  const text = hours.trim().replace(/(?<=\d)_(?=\d)/g, "");
  return /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i.test(text) ? Number(text) : NaN;
}

// Archived months may also leave project empty or missing.
function toEntry(record: unknown, where: string): Entry {
  const raw = record as Record<string, unknown> | null;
  const entry: unknown = raw && { ...raw, project: raw.project || "unassigned", hours: parseHours(raw.hours) };
  if (!isEntry(entry)) throw new Error(`invalid entry at ${where}: ${JSON.stringify(record)}`);
  return entry;
}

function* load(dirs: string[]): Generator<Entry> {
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  for (const dir of dirs) {
    for (const path of jsonFiles(dir || ".")) {
      const records: unknown = JSON.parse(decoder.decode(readFileSync(path)));
      if (!Array.isArray(records)) throw new Error(`not a list of entries: ${path}`);
      for (const [index, record] of records.entries()) yield toEntry(record, `${path}[${index}]`);
    }
  }
}

function byCodePoint(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

// Two decimals with ties going to even, as in the reports already written.
// toFixed rounds ties up. Only odd multiples of 1/8 can tie exactly.
function fixed2(x: number): string {
  if (x >= 1e21) return `${BigInt(x)}.00`;
  if (!Number.isInteger(x * 8) || Number.isInteger(x * 4)) return x.toFixed(2);
  const below = Math.floor(x * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
}

// padEnd counts UTF-16 units; the column width is in characters.
function padName(name: string, width: number): string {
  return name + " ".repeat(Math.max(0, width - [...name].length));
}

function main(argv: string[]): void {
  const dirs = argv.length > 0 ? argv : ["data/entries"];
  const totals = new Map<string, Map<string, number>>();
  for (const { person, project, hours } of load(dirs)) {
    const projects = totals.get(person) ?? new Map<string, number>();
    totals.set(person, projects.set(project, (projects.get(project) ?? 0) + hours));
  }
  let grand = 0;
  let out = "";
  for (const [person, projects] of [...totals].sort(([a], [b]) => byCodePoint(a, b))) {
    out += `${person}\n`;
    for (const [project, hours] of [...projects].sort(([a], [b]) => byCodePoint(a, b))) {
      grand += hours;
      out += `  ${padName(project, 12)}${fixed2(hours).padStart(8)}\n`;
    }
  }
  out += `total${fixed2(grand).padStart(17)}\n`;
  process.stdout.write(out);
}

main(process.argv.slice(2));
