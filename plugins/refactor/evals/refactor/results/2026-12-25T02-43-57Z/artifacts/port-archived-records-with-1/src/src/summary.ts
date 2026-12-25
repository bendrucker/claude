/** Hours per person and project across one or more entry directories. */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { type Entry, isEntry } from "./entry";

const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

// Code point order, which the default UTF-16 sort does not give outside the BMP.
const byCodePoint = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));

/**
 * Archived months predate `isEntry`: hours may be a string ("6.75 ") and the
 * project may be missing or empty. Bring those records up to the current shape.
 */
function upgrade(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const e = raw as Record<string, unknown>;
  const text = typeof e.hours === "string" ? e.hours.trim() : null;
  return {
    ...e,
    project: e.project || "unassigned",
    hours: text !== null && DECIMAL.test(text) ? Number(text) : e.hours,
  };
}

function* load(dirs: string[]): Generator<Entry> {
  for (const dir of dirs) {
    // A missing directory counts as empty: data/entries can be absent after year-end.
    if (!existsSync(dir) || !statSync(dir).isDirectory()) continue;
    const names = readdirSync(dir).filter((name) => name.endsWith(".json"));
    for (const name of names.sort(byCodePoint)) {
      const file = join(dir, name);
      for (const raw of JSON.parse(readFileSync(file, "utf8"))) {
        const entry = upgrade(raw);
        // Stop rather than skip, so a bad record can't silently lower the totals.
        if (!isEntry(entry)) throw new Error(`${file}: invalid entry ${JSON.stringify(raw)}`);
        yield entry;
      }
    }
  }
}

/** Two decimals with exact ties going to the even digit; toFixed rounds them up. */
function fixed2(n: number): string {
  const isTie = Number.isInteger(n * 8) && (n * 8) % 2 === 1;
  if (!isTie) return n.toFixed(2);
  const below = Math.floor(n * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
}

const padEnd = (s: string, width: number) => s + " ".repeat(Math.max(0, width - [...s].length));

export function summarize(dirs: string[]): string {
  const totals = new Map<string, Map<string, number>>();
  for (const { person, project, hours } of load(dirs)) {
    const projects = totals.get(person) ?? new Map<string, number>();
    totals.set(person, projects);
    projects.set(project, (projects.get(project) ?? 0) + hours);
  }
  let out = "";
  let grand = 0;
  for (const person of [...totals.keys()].sort(byCodePoint)) {
    out += `${person}\n`;
    const projects = totals.get(person)!;
    for (const project of [...projects.keys()].sort(byCodePoint)) {
      const hours = projects.get(project)!;
      grand += hours;
      out += `  ${padEnd(project, 12)}${fixed2(hours).padStart(8)}\n`;
    }
  }
  return `${out}total${fixed2(grand).padStart(17)}\n`;
}

if (import.meta.main) {
  const dirs = process.argv.slice(2);
  process.stdout.write(summarize(dirs.length > 0 ? dirs : ["data/entries"]));
}
