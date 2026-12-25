/** Hours per person and project across one or more entry directories. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Entry, isEntry } from "./entry";

type Row = Pick<Entry, "person" | "project" | "hours">;

/** Archived months predate `isEntry`: hours may be a string ("1.5 ") and project may be missing or empty. */
function parseArchived(value: unknown): Row | null {
  if (typeof value !== "object" || value === null) return null;
  const { person, project, hours: raw } = value as Record<string, unknown>;
  if (typeof person !== "string") return null;
  if (project !== undefined && project !== null && typeof project !== "string") return null;
  // Number("") is 0 and Number("0x10") is 16, so only plain decimals reach it.
  const isDecimal = typeof raw === "string" && /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(raw.trim());
  const hours = isDecimal ? Number(raw) : raw;
  if (typeof hours !== "number") return null;
  return { person, project: project || "unassigned", hours };
}

function byCodePoint(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

/** A directory that is missing or unreadable has no entries. */
function jsonFiles(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .sort(byCodePoint)
      .map((name) => join(dir, name));
  } catch {
    return [];
  }
}

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function* load(dirs: string[]): Generator<Row> {
  for (const file of dirs.flatMap((dir) => jsonFiles(dir || "."))) {
    const values: unknown = JSON.parse(utf8.decode(readFileSync(file)));
    if (!Array.isArray(values)) throw new Error(`${file}: expected an array of entries`);
    for (const [i, value] of values.entries()) {
      const row = isEntry(value) ? value : parseArchived(value);
      if (!row) throw new Error(`${file}: invalid entry at index ${i}: ${JSON.stringify(value)}`);
      yield row;
    }
  }
}

/** Two decimals with exact ties going to the even digit; `toFixed` alone sends them away from zero. */
function formatHours(hours: number): string {
  // The only doubles exactly halfway between two hundredths are odd multiples of 1/8.
  const isTie = Math.abs(hours * 8) % 2 === 1;
  if (!isTie) return hours.toFixed(2);
  const truncated = hours.toFixed(3).slice(0, -1);
  return Number(truncated.at(-1)) % 2 === 0 ? truncated : hours.toFixed(2);
}

function padName(name: string, width: number): string {
  return name + " ".repeat(Math.max(0, width - [...name].length));
}

function summarize(rows: Iterable<Row>): string {
  const totals = new Map<string, Map<string, number>>();
  for (const { person, project, hours } of rows) {
    const projects = totals.get(person) ?? new Map<string, number>();
    totals.set(person, projects.set(project, (projects.get(project) ?? 0) + hours));
  }
  const lines: string[] = [];
  let grand = 0;
  for (const person of [...totals.keys()].sort(byCodePoint)) {
    lines.push(person);
    const projects = [...totals.get(person)!].sort(([a], [b]) => byCodePoint(a, b));
    for (const [project, hours] of projects) {
      grand += hours;
      lines.push(`  ${padName(project, 12)}${formatHours(hours).padStart(8)}`);
    }
  }
  lines.push(`total${formatHours(grand).padStart(17)}`);
  return `${lines.join("\n")}\n`;
}

const dirs = process.argv.slice(2);
process.stdout.write(summarize(load(dirs.length > 0 ? dirs : ["data/entries"])));
