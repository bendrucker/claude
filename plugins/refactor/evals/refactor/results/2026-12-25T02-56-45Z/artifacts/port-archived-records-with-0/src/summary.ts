// Hours per person and project across one or more entry directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

interface Hours {
  person: string;
  project: string;
  hours: number;
}

// Code point order. The default sort compares UTF-16 units.
const byCodePoint = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));

// A decimal number, with optional surrounding space and "_" between digits, or inf/nan.
const DIGITS = String.raw`\d(?:_?\d)*`;
const NUMBER = new RegExp(
  String.raw`^\s*([+-]?(?:(?:${DIGITS}(?:\.(?:${DIGITS})?)?|\.${DIGITS})(?:e[+-]?${DIGITS})?|inf(?:inity)?|nan))\s*$`,
  "i",
);

function parseHours(value: unknown): number {
  if (typeof value === "number" || typeof value === "boolean") return Number(value);
  const text = typeof value === "string" ? NUMBER.exec(value)?.[1] : undefined;
  if (text === undefined) throw new Error(`invalid hours: ${JSON.stringify(value)}`);
  // Number() knows "Infinity" but not "inf", and returns NaN for "nan" as wanted.
  return Number(text.replaceAll("_", "").replace(/inf(inity)?/i, "Infinity"));
}

// Deliberately looser than isEntry: stored entries include string hours and
// missing or empty projects, and all of them count toward the totals.
function parseEntry(value: unknown): Hours {
  const e = (value ?? {}) as Record<string, unknown>;
  // [] and {} count as no project, like "" and null.
  const empty = typeof e.project === "object" && e.project !== null && Object.keys(e.project).length === 0;
  const project = (!empty && e.project) || "unassigned";
  // A lone surrogate cannot be printed, so it is an error and not a replacement character.
  if (typeof e.person !== "string" || typeof project !== "string" || !`${e.person}${project}`.isWellFormed()) {
    throw new Error(`invalid entry: ${JSON.stringify(value)}`);
  }
  return { person: e.person, project, hours: parseHours(e.hours) };
}

function jsonFiles(dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return []; // A missing or unreadable directory contributes no entries.
  }
  return names
    .filter((name) => name.endsWith(".json"))
    .sort(byCodePoint)
    .map((name) => join(dir, name));
}

// Rejects bad UTF-8 and byte order marks instead of silently repairing them.
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function load(dirs: string[]): Hours[] {
  return dirs.flatMap((dir) =>
    jsonFiles(dir || ".").flatMap((path) => {
      const entries: unknown = JSON.parse(utf8.decode(readFileSync(path)));
      if (!Array.isArray(entries)) throw new Error(`not a list of entries: ${path}`);
      return entries.map(parseEntry);
    }),
  );
}

// Two decimals with ties to even, so reports match the ones already written.
// toFixed rounds ties away from zero. A double is an exact tie only if it is an odd eighth.
function fixed(n: number): string {
  if (Number.isNaN(n)) return "nan";
  if (!Number.isFinite(n)) return n > 0 ? "inf" : "-inf";
  if (Math.abs(n) >= 1e21) return `${BigInt(n)}.00`; // toFixed switches to exponents here
  const text = n.toFixed(2);
  const last = Number(text.at(-1));
  return Math.abs((n * 8) % 2) === 1 && last % 2 === 1 ? `${text.slice(0, -1)}${last - 1}` : text;
}

function summarize(entries: Hours[]): string {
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
      // Pad by code points; padEnd counts UTF-16 units.
      const padding = " ".repeat(Math.max(0, 12 - [...project].length));
      lines.push(`  ${project}${padding}${fixed(hours).padStart(8)}`);
    }
  }
  lines.push(`total${fixed(grand).padStart(17)}`);
  return `${lines.join("\n")}\n`;
}

const argv = process.argv.slice(2);
try {
  process.stdout.write(summarize(load(argv.length ? argv : ["data/entries"])));
} catch (error) {
  console.error(`summary: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}
