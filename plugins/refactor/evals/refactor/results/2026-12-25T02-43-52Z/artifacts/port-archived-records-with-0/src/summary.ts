// Hours per person and project across one or more entry directories.
//
// Entries are deliberately not checked with isEntry: archived months hold hours
// as strings and have blank or missing projects, and all of them must count.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Totals = Map<string, Map<string, number>>;

// A missing or unreadable directory contributes no entries.
function jsonFiles(dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  return names
    .filter((name) => name.endsWith(".json"))
    .sort(byCodePoint)
    .map((name) => join(dir, name));
}

// The default sort compares UTF-16 units, which misorders astral characters.
function byCodePoint(a: string, b: string): number {
  const x = Array.from(a, (c) => c.codePointAt(0)!);
  const y = Array.from(b, (c) => c.codePointAt(0)!);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (x[i] !== y[i]) return x[i]! - y[i]!;
  }
  return x.length - y.length;
}

function readEntries(path: string): unknown[] {
  // Invalid UTF-8 and a byte order mark are errors, not something to repair.
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(path));
  const data: unknown = JSON.parse(text);
  if (Array.isArray(data)) return data;
  if (data === "" || (typeof data === "object" && data !== null && Object.keys(data).length === 0)) return [];
  throw new Error("expected a list of entries");
}

const DIGITS = String.raw`\d(?:_?\d)*`;
const NUMERIC = new RegExp(
  String.raw`^[+-]?(?:(?:${DIGITS}(?:\.(?:${DIGITS})?)?|\.${DIGITS})(?:e[+-]?${DIGITS})?|inf(?:inity)?|nan)$`,
  "i",
);

// Accepts what Python's float() accepts. Number() would turn "" and null into 0.
function toHours(value: unknown): number {
  if (typeof value === "number" || typeof value === "boolean") return Number(value);
  if (typeof value === "string") {
    const text = value.trim();
    if (NUMERIC.test(text)) {
      const plain = text.replaceAll("_", "").toLowerCase();
      if (plain.endsWith("nan")) return NaN;
      if (/inf(inity)?$/.test(plain)) return plain.startsWith("-") ? -Infinity : Infinity;
      return Number(plain);
    }
  }
  throw new Error(`invalid hours: ${JSON.stringify(value)}`);
}

// Blank, missing and other empty values are all "unassigned".
function toProject(value: unknown): string {
  if (typeof value === "string") return value || "unassigned";
  const empty =
    value === undefined ||
    value === null ||
    value === false ||
    value === 0 ||
    (typeof value === "object" && Object.keys(value).length === 0);
  if (empty) return "unassigned";
  throw new Error(`invalid project: ${JSON.stringify(value)}`);
}

function add(totals: Totals, entry: unknown): void {
  const { person, project, hours } = entry as Record<string, unknown>;
  if (typeof person !== "string") throw new Error(`invalid person: ${JSON.stringify(person)}`);
  const projects = totals.get(person) ?? new Map<string, number>();
  totals.set(person, projects);
  const name = toProject(project);
  projects.set(name, (projects.get(name) ?? 0) + toHours(hours));
}

function total(dirs: string[]): Totals {
  const totals: Totals = new Map();
  for (const dir of dirs) {
    // An empty argument means the current directory.
    for (const path of jsonFiles(dir || ".")) {
      try {
        for (const entry of readEntries(path)) add(totals, entry);
      } catch (error) {
        throw new Error(`${path}: ${(error as Error).message}`);
      }
    }
  }
  return totals;
}

// Two decimals with ties going to even, as in the existing reports. toFixed
// rounds ties up, and the only exact ties are odd multiples of 1/8.
function toCents(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  const isTie = Number.isInteger(value * 8) && !Number.isInteger(value * 4);
  // toFixed switches to exponent notation from 1e21, where every number is whole.
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.00`;
  if (!isTie) return value.toFixed(2);
  const below = Math.floor(value * 100);
  const even = below % 2 === 0 ? below : below + 1;
  const text = (even / 100).toFixed(2);
  return even === 0 && value < 0 ? `-${text}` : text;
}

function render(totals: Totals): string {
  const lines: string[] = [];
  let grand = 0;
  for (const person of [...totals.keys()].sort(byCodePoint)) {
    lines.push(person);
    const projects = totals.get(person)!;
    for (const project of [...projects.keys()].sort(byCodePoint)) {
      const hours = projects.get(project)!;
      grand += hours;
      // Pad by code points; padEnd counts an emoji as two.
      const padding = " ".repeat(Math.max(0, 12 - [...project].length));
      lines.push(`  ${project}${padding}${toCents(hours).padStart(8)}`);
    }
  }
  lines.push(`total${toCents(grand).padStart(17)}`);
  return lines.map((line) => `${line}\n`).join("");
}

const dirs = process.argv.slice(2);
try {
  process.stdout.write(render(total(dirs.length ? dirs : ["data/entries"])));
} catch (error) {
  console.error(`summary: ${(error as Error).message}`);
  process.exitCode = 1;
}
