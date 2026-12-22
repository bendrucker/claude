// Hours per person and project across one or more entry directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Not checked with isEntry: archived months hold string hours and blank or
// missing projects, which the reports have to keep counting.
interface Row {
  person: string;
  project: string;
  hours: number;
}

const DIGITS = String.raw`\d+(?:_\d+)*`;
const DECIMAL = new RegExp(
  String.raw`^[+-]?(?:${DIGITS}(?:\.(?:${DIGITS})?)?|\.${DIGITS})(?:e[+-]?${DIGITS})?$`,
  "i",
);

// Accepts what Python's float() accepts, apart from non-ASCII digits. Number()
// alone would read "" as 0 and "0x10" as 16.
function parseHours(value: unknown): number {
  if (typeof value === "number" || typeof value === "boolean") return Number(value);
  if (typeof value === "string") {
    const text = value.trim();
    if (DECIMAL.test(text)) return Number(text.replaceAll("_", ""));
    const special = /^([+-]?)(inf(?:inity)?|nan)$/i.exec(text);
    if (special) {
      if (special[2]!.toLowerCase() === "nan") return NaN;
      return special[1] === "-" ? -Infinity : Infinity;
    }
  }
  throw new Error(`invalid hours: ${JSON.stringify(value)}`);
}

function parseRow(value: unknown): Row {
  const e = (value ?? {}) as Record<string, unknown>;
  const project = e.project || "unassigned";
  if (typeof e.person !== "string" || typeof project !== "string") {
    throw new Error(`invalid entry: ${JSON.stringify(value)}`);
  }
  return { person: e.person, project, hours: parseHours(e.hours) };
}

// A missing directory has no entries.
function jsonFiles(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .sort(byCodePoint)
      .map((name) => join(dir, name));
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === "ENOENT" || code === "ENOTDIR") return [];
    throw error;
  }
}

function load(dirs: string[]): Row[] {
  const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  return dirs.flatMap((dir) =>
    jsonFiles(dir || ".").flatMap((path) => {
      const entries: unknown = JSON.parse(utf8.decode(readFileSync(path)));
      if (!Array.isArray(entries)) throw new Error(`${path}: expected an array of entries`);
      return entries.map(parseRow);
    }),
  );
}

// UTF-8 byte order is code point order; the default sort compares UTF-16 units.
function byCodePoint(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

// Two decimals with ties going to the even digit, as the reports have always
// been rounded. toFixed() rounds ties up. The only exact ties are odd eighths.
function fixed2(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  if (Math.abs((x * 8) % 2) !== 1) return x.toFixed(2);
  const below = Math.floor(x * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
}

export function summarize(dirs: string[]): string {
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
      const padding = " ".repeat(Math.max(0, 12 - [...project].length));
      out += `  ${project}${padding}${fixed2(hours).padStart(8)}\n`;
    }
  }
  return `${out}total${fixed2(grand).padStart(17)}\n`;
}

if (import.meta.main) {
  const dirs = process.argv.slice(2);
  process.stdout.write(summarize(dirs.length ? dirs : ["data/entries"]));
}
