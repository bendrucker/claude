/** Hours per person and project across one or more entry directories. */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type Entry, isEntry } from "./entry";

// Code point order; the default sort compares UTF-16 units.
const byCodePoint = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));

/** Archived months predate `isEntry`: hours may be a string like "6.75 ", and project may be missing or empty. */
function toEntry(raw: unknown, source: string): Entry {
  const record = raw as Partial<Record<keyof Entry, unknown>> | null;
  const entry: unknown = {
    ...record,
    project: record?.project || "unassigned",
    hours: typeof record?.hours === "string" ? Number(record.hours) : record?.hours,
  };
  if (!isEntry(entry)) throw new Error(`${source}: invalid entry ${JSON.stringify(raw)}`);
  return entry;
}

function jsonFiles(dir: string): string[] {
  try {
    return readdirSync(dir).filter((name) => name.endsWith(".json")).sort(byCodePoint);
  } catch {
    return []; // A missing directory has no entries, e.g. data/entries once every month is archived.
  }
}

function* load(dirs: string[]): Generator<Entry> {
  for (const dir of dirs.map((d) => resolve(d))) {
    for (const name of jsonFiles(dir)) {
      const path = resolve(dir, name);
      const records: unknown[] = JSON.parse(readFileSync(path, "utf8"));
      for (const raw of records) yield toEntry(raw, path);
    }
  }
}

/** Two decimals with exact ties to even (0.125 -> 0.12), where `toFixed` rounds them up. */
function formatHours(hours: number): string {
  const fraction = hours % 1;
  const tiesDown = fraction === 0.125 || fraction === 0.625;
  return (tiesDown ? hours - 0.005 : hours).toFixed(2);
}

function padEnd(text: string, width: number): string {
  return text + " ".repeat(Math.max(0, width - [...text].length));
}

export function summarize(dirs: string[]): string {
  const totals = new Map<string, Map<string, number>>();
  for (const { person, project, hours } of load(dirs)) {
    const projects = totals.get(person) ?? new Map<string, number>();
    totals.set(person, projects.set(project, (projects.get(project) ?? 0) + hours));
  }
  let grand = 0;
  const lines: string[] = [];
  for (const person of [...totals.keys()].sort(byCodePoint)) {
    lines.push(person);
    const projects = totals.get(person)!;
    for (const project of [...projects.keys()].sort(byCodePoint)) {
      const hours = projects.get(project)!;
      grand += hours;
      lines.push(`  ${padEnd(project, 12)}${formatHours(hours).padStart(8)}`);
    }
  }
  lines.push(`total${formatHours(grand).padStart(17)}`);
  return `${lines.join("\n")}\n`;
}

if (import.meta.main) {
  const dirs = process.argv.slice(2);
  process.stdout.write(summarize(dirs.length > 0 ? dirs : ["data/entries"]));
}
