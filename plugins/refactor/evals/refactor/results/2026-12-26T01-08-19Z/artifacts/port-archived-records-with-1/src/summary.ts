/** Hours per person and project across one or more entry directories. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Entry, isEntry } from "./entry";

/** Archived months hold hours as strings and entries without a project, so convert those before checking. */
function toEntry(raw: unknown, file: string): Entry {
  const e = (typeof raw === "object" ? raw : null) as Record<string, unknown> | null;
  const entry: unknown = e && {
    ...e,
    project: e.project || "unassigned",
    hours: typeof e.hours === "string" ? Number(e.hours) : e.hours,
  };
  if (!isEntry(entry)) throw new Error(`invalid entry in ${file}: ${JSON.stringify(raw)}`);
  return entry;
}

/** Code point order; the default sort compares UTF-16 units. */
const byCodePoint = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));

/** A directory that does not exist has no entries. */
function jsonFiles(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .sort(byCodePoint)
      .map((name) => join(dir, name));
  } catch (err) {
    const { code } = err as NodeJS.ErrnoException;
    if (code === "ENOENT" || code === "ENOTDIR") return [];
    throw err;
  }
}

function load(dirs: string[]): Entry[] {
  return dirs.flatMap(jsonFiles).flatMap((file) => {
    const entries: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (!Array.isArray(entries)) throw new Error(`expected an array of entries in ${file}`);
    return entries.map((raw) => toEntry(raw, file));
  });
}

/** Two decimals with exact ties to even (0.125 is 0.12); toFixed rounds ties up. Only odd eighths can tie. */
function formatHours(hours: number): string {
  if (Math.abs(hours * 8) % 2 !== 1) return hours.toFixed(2);
  const below = Math.floor(hours * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
}

/** Pads by code point, so a character outside the BMP counts once. */
const padRight = (text: string, width: number) => text + " ".repeat(Math.max(0, width - [...text].length));

export function summarize(entries: Entry[]): string {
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
      lines.push(`  ${padRight(project, 12)}${formatHours(hours).padStart(8)}`);
    }
  }
  lines.push(`total${formatHours(grand).padStart(17)}`);
  return `${lines.join("\n")}\n`;
}

if (import.meta.main) {
  const dirs = process.argv.slice(2);
  process.stdout.write(summarize(load(dirs.length > 0 ? dirs : ["data/entries"])));
}
