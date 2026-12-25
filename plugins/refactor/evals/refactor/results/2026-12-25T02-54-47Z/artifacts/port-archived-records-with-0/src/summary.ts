/** Hours per person and project across one or more entry directories. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isEntry } from "./entry";

interface Row {
  person: string;
  project: string;
  hours: number;
}

const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

function parseHours(value: unknown): number | undefined {
  if (typeof value === "number") return value;
  if (typeof value === "string" && DECIMAL.test(value.trim())) return Number(value);
  return undefined;
}

/**
 * Archived months predate `isEntry`: hours may be a string such as "6.75 ", and project may be
 * missing or empty. Those records still count toward the totals.
 */
function parseArchived(value: unknown): Row | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const e = value as Record<string, unknown>;
  const project = e.project || "unassigned";
  const hours = parseHours(e.hours);
  if (typeof e.person !== "string" || typeof project !== "string" || hours === undefined) return undefined;
  return { person: e.person, project, hours };
}

/** A directory that is missing or unreadable has no entries. */
function jsonFiles(dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  return names.filter((name) => name.endsWith(".json")).sort(byCodePoint).map((name) => join(dir, name));
}

function* load(dirs: string[]): Generator<Row> {
  for (const dir of dirs) {
    for (const file of jsonFiles(dir || ".")) {
      const records: unknown = JSON.parse(readFileSync(file, "utf8"));
      if (!Array.isArray(records)) throw new Error(`${file}: expected an array of entries`);
      for (const [i, record] of records.entries()) {
        const row = isEntry(record) ? record : parseArchived(record);
        if (!row) throw new Error(`${file}: invalid entry at index ${i}: ${JSON.stringify(record)}`);
        yield row;
      }
    }
  }
}

/** Default string order compares UTF-16 units, which misplaces characters above U+FFFF. */
function byCodePoint(a: string, b: string): number {
  const x = Array.from(a, (c) => c.codePointAt(0)!);
  const y = Array.from(b, (c) => c.codePointAt(0)!);
  for (let i = 0; i < x.length && i < y.length; i++) {
    if (x[i] !== y[i]) return x[i]! - y[i]!;
  }
  return x.length - y.length;
}

/** Two decimals, with exact ties going to the even digit (0.125 -> 0.12); toFixed rounds them up. */
function formatHours(hours: number): string {
  // Only odd multiples of 1/8 are exactly halfway between two hundredths in binary.
  if (Math.abs(hours * 8) % 2 !== 1) return hours.toFixed(2);
  const below = Math.floor(hours * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
}

/** Pads by code point, unlike padEnd. */
function padProject(project: string): string {
  return project + " ".repeat(Math.max(0, 12 - Array.from(project).length));
}

export function summarize(dirs: string[]): string {
  const totals = new Map<string, Map<string, number>>();
  for (const { person, project, hours } of load(dirs)) {
    const projects = totals.get(person) ?? new Map<string, number>();
    totals.set(person, projects);
    projects.set(project, (projects.get(project) ?? 0) + hours);
  }

  let grand = 0;
  let out = "";
  for (const person of [...totals.keys()].sort(byCodePoint)) {
    out += `${person}\n`;
    const projects = totals.get(person)!;
    for (const project of [...projects.keys()].sort(byCodePoint)) {
      const hours = projects.get(project)!;
      grand += hours;
      out += `  ${padProject(project)}${formatHours(hours).padStart(8)}\n`;
    }
  }
  return `${out}total${formatHours(grand).padStart(17)}\n`;
}

if (import.meta.main) {
  const dirs = process.argv.slice(2);
  process.stdout.write(summarize(dirs.length > 0 ? dirs : ["data/entries"]));
}
