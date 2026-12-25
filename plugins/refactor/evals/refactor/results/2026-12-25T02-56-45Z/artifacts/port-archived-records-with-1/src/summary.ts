// Hours per person and project across one or more entry directories.
import { readdirSync, readFileSync } from "node:fs";

// Entries are not filtered with isEntry: archived months hold string hours and
// blank or missing projects, which all count toward the totals.

type Totals = Map<string, Map<string, number>>;

// Code point order. The default sort compares UTF-16 code units.
const byCodePoint = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));

// A missing or unreadable directory contributes no entries.
function jsonFiles(dir: string): string[] {
  const base = dir || ".";
  let names: string[];
  try {
    names = readdirSync(base);
  } catch {
    return [];
  }
  return names
    .filter((name) => name.endsWith(".json"))
    .sort(byCodePoint)
    .map((name) => `${base}/${name}`);
}

function readEntries(path: string): unknown[] {
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const data: unknown = JSON.parse(decoder.decode(readFileSync(path)));
  if (Array.isArray(data)) return data;
  if (data === "" || (typeof data === "object" && data !== null && Object.keys(data).length === 0)) return [];
  throw new TypeError(`${path}: expected a list of entries`);
}

// The whitespace Python's float() strips. Unlike \s, it has \x85 and lacks ﻿.
const SPACE = "[\\t-\\r \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const PADDING = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");

// The forms stored hours take: a number, or a decimal string that may carry
// surrounding whitespace. Matches Python's float(), except for non-ASCII digits.
function toHours(value: unknown): number {
  if (typeof value === "number" || typeof value === "boolean") return Number(value);
  if (typeof value === "string") {
    const text = value.replace(PADDING, "").replace(/(?<=\d)_(?=\d)/g, "");
    if (/^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i.test(text)) return Number(text);
    const special = /^([+-]?)(inf|infinity|nan)$/i.exec(text);
    if (special) return special[2]!.toLowerCase() === "nan" ? NaN : special[1] === "-" ? -Infinity : Infinity;
  }
  throw new TypeError(`invalid hours: ${JSON.stringify(value)}`);
}

function isBlank(value: unknown): boolean {
  if (!value) return true;
  return typeof value === "object" && Object.keys(value).length === 0;
}

function toName(value: unknown, field: string): string {
  if (typeof value === "string" && value.isWellFormed()) return value;
  throw new TypeError(`invalid ${field}: ${JSON.stringify(value)}`);
}

function load(dirs: string[]): Totals {
  const totals: Totals = new Map();
  for (const path of dirs.flatMap(jsonFiles)) {
    for (const entry of readEntries(path)) {
      const e = entry as Record<string, unknown>;
      const person = toName(e.person, "person");
      const project = isBlank(e.project) ? "unassigned" : toName(e.project, "project");
      const projects = totals.get(person) ?? new Map<string, number>();
      totals.set(person, projects);
      projects.set(project, (projects.get(project) ?? 0) + toHours(e.hours));
    }
  }
  return totals;
}

// Two decimals with ties to even, computed from the exact binary value.
// Number.prototype.toFixed rounds ties up: 0.125 would print as 0.13, not 0.12.
function fixed2(x: number): string {
  if (Number.isNaN(x)) return "nan";
  const sign = x < 0 || Object.is(x, -0) ? "-" : "";
  if (!Number.isFinite(x)) return `${sign}inf`;
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, Math.abs(x));
  const bits = view.getBigUint64(0);
  const exponent = bits >> 52n;
  const fraction = bits & ((1n << 52n) - 1n);
  const mantissa = exponent ? fraction | (1n << 52n) : fraction;
  const shift = (exponent || 1n) - 1075n;
  let cents = mantissa * 100n;
  if (shift >= 0n) {
    cents <<= shift;
  } else {
    const divisor = 1n << -shift;
    const twice = (cents % divisor) * 2n;
    cents /= divisor;
    if (twice > divisor || (twice === divisor && cents % 2n === 1n)) cents += 1n;
  }
  const digits = cents.toString().padStart(3, "0");
  return `${sign}${digits.slice(0, -2)}.${digits.slice(-2)}`;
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
      // Pad by code points; padEnd counts UTF-16 units.
      const padding = " ".repeat(Math.max(0, 12 - [...project].length));
      lines.push(`  ${project}${padding}${fixed2(hours).padStart(8)}`);
    }
  }
  lines.push(`total${fixed2(grand).padStart(17)}`);
  return `${lines.join("\n")}\n`;
}

const argv = process.argv.slice(2);
process.stdout.write(render(load(argv.length ? argv : ["data/entries"])));
