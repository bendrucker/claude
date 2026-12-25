/** Hours per person and project across one or more entry directories. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Not checked with isEntry: archived months hold string hours and blank or
// missing projects, which isEntry rejects and reports must still count.
interface Row {
  person: string;
  project: string;
  hours: number;
}

// Decimal text as Python's float() reads it. Number() would also accept "" and "0x10".
const DIGITS = String.raw`\d(?:_?\d)*`;
const DECIMAL = new RegExp(
  String.raw`^[+-]?(?:(?:${DIGITS}(?:\.(?:${DIGITS})?)?|\.${DIGITS})(?:e[+-]?${DIGITS})?|inf(?:inity)?|nan)$`,
  "i",
);

function toHours(value: unknown): number {
  if (typeof value === "number" || typeof value === "boolean") return Number(value);
  if (typeof value === "string") {
    const text = value.trim();
    if (DECIMAL.test(text)) {
      // Number() spells infinity out and takes no underscores.
      return Number(text.replaceAll("_", "").replace(/inf(inity)?$/i, "Infinity"));
    }
  }
  throw new Error(`invalid hours: ${JSON.stringify(value)}`);
}

// Python's truthiness: [] and {} are also blank.
const isBlank = (value: unknown) =>
  !value || (typeof value === "object" && Object.keys(value).length === 0);

function toRow(value: unknown): Row {
  const e = (value ?? {}) as Record<string, unknown>;
  const person = e.person;
  const project = isBlank(e.project) ? "unassigned" : e.project;
  if (typeof person !== "string" || typeof project !== "string") {
    throw new Error(`invalid entry: ${JSON.stringify(value)}`);
  }
  return { person, project, hours: toHours(e.hours) };
}

// Code point order, as Python sorts strings. The default sort compares UTF-16 units.
const byCodePoint = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));

function jsonFiles(dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return []; // A missing or unreadable directory contributes nothing.
  }
  return names.filter((name) => name.endsWith(".json")).sort(byCodePoint).map((name) => join(dir, name));
}

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function* load(dirs: string[]): Generator<Row> {
  for (const dir of dirs) {
    for (const path of jsonFiles(dir || ".")) {
      const entries: unknown = JSON.parse(utf8.decode(readFileSync(path)));
      if (!Array.isArray(entries)) throw new Error(`${path}: expected a list of entries`);
      for (const entry of entries) yield toRow(entry);
    }
  }
}

/** Two decimals with exact ties going to even. toFixed() rounds them away from zero. */
function fixed2(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  // The only doubles exactly halfway between two hundredths are odd multiples of 1/8.
  if (!Number.isInteger(x * 8) || Number.isInteger(x * 4)) return x.toFixed(2);
  const below = Math.floor(Math.abs(x) * 100);
  const even = below % 2 === 0 ? below : below + 1;
  return `${x < 0 ? "-" : ""}${(even / 100).toFixed(2)}`;
}

// padEnd() counts UTF-16 units; the column width is in code points.
const column = (text: string, width: number) => text + " ".repeat(Math.max(0, width - [...text].length));

function main(argv: string[]): void {
  const dirs = argv.length ? argv : ["data/entries"];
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
      out += `  ${column(project, 12)}${fixed2(hours).padStart(8)}\n`;
    }
  }
  out += `total${fixed2(grand).padStart(17)}\n`;
  process.stdout.write(out);
}

main(process.argv.slice(2));
