// Hours per person and project across one or more entry directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// isEntry is deliberately not used here: it describes what the API accepts today, while
// files on disk also hold string hours and blank or missing projects, which must still count.
interface StoredEntry {
  person?: unknown;
  project?: unknown;
  hours?: unknown;
}

const DECIMAL = /^[+-]?(\d+(_\d+)*(\.(\d+(_\d+)*)?)?|\.\d+(_\d+)*)([eE][+-]?\d+(_\d+)*)?$/;

// Code point order. The default sort compares UTF-16 units, which differs outside the BMP.
function byCodePoint(a: string, b: string): number {
  const x = Array.from(a, (c) => c.codePointAt(0)!);
  const y = Array.from(b, (c) => c.codePointAt(0)!);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (x[i] !== y[i]) return x[i]! - y[i]!;
  }
  return x.length - y.length;
}

// Two decimals with ties going to the even digit, so totals match earlier reports.
// toFixed rounds ties up. A double is an exact tie only if it is an odd multiple of 1/8.
function fixed2(value: number): string {
  if (Math.abs((value * 8) % 2) !== 1) return value.toFixed(2);
  const below = Math.floor(value * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
}

function parseHours(value: unknown): number {
  let hours = NaN;
  if (typeof value === "number") hours = value;
  else if (typeof value === "string" && DECIMAL.test(value.trim())) hours = Number(value.trim().replaceAll("_", ""));
  if (!Number.isFinite(hours)) throw new Error(`invalid hours: ${JSON.stringify(value)}`);
  return hours;
}

function jsonFiles(dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return []; // a missing or unreadable directory contributes nothing
  }
  return names
    .filter((name) => name.endsWith(".json"))
    .sort(byCodePoint)
    .map((name) => join(dir, name));
}

function load(path: string): StoredEntry[] {
  // Fail on bad UTF-8 rather than substituting characters into names.
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(path));
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data)) throw new Error(`${path}: expected a list of entries`);
  return data;
}

function summarize(dirs: string[]): string {
  const totals = new Map<string, Map<string, number>>();
  for (const path of dirs.flatMap((dir) => jsonFiles(dir || "."))) {
    for (const entry of load(path)) {
      const { person } = entry;
      const project = entry.project || "unassigned";
      if (typeof person !== "string" || typeof project !== "string") {
        throw new Error(`${path}: invalid entry: ${JSON.stringify(entry)}`);
      }
      const projects = totals.get(person) ?? new Map<string, number>();
      totals.set(person, projects);
      projects.set(project, (projects.get(project) ?? 0) + parseHours(entry.hours));
    }
  }

  let report = "";
  let grand = 0;
  for (const person of [...totals.keys()].sort(byCodePoint)) {
    report += `${person}\n`;
    const projects = totals.get(person)!;
    for (const project of [...projects.keys()].sort(byCodePoint)) {
      const hours = projects.get(project)!;
      grand += hours;
      const padding = " ".repeat(Math.max(0, 12 - [...project].length));
      report += `  ${project}${padding}${fixed2(hours).padStart(8)}\n`;
    }
  }
  return `${report}total${fixed2(grand).padStart(17)}\n`;
}

const args = process.argv.slice(2);
process.stdout.write(summarize(args.length ? args : ["data/entries"]));
