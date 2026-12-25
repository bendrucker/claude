// Hours per person and project across one or more entry directories.
import { readdirSync, readFileSync } from "node:fs";

// Deliberately looser than isEntry: archived months hold hours as strings ("6.75 ")
// and entries with an empty or missing project, all of which count toward the totals.
function parseEntry(value: unknown) {
  if (typeof value !== "object" || value === null) throw new Error(`not an entry: ${JSON.stringify(value)}`);
  const e = value as Record<string, unknown>;
  const person = e.person;
  const project = e.project || "unassigned";
  if (typeof person !== "string" || typeof project !== "string" || !`${person}${project}`.isWellFormed()) {
    throw new Error(`bad person or project: ${JSON.stringify(value)}`);
  }
  return { person, project, hours: parseHours(e.hours) };
}

// Accepts what Python's float() does. Number() alone would turn "" and null into 0.
function parseHours(value: unknown): number {
  if (typeof value === "number" || typeof value === "boolean") return Number(value);
  if (typeof value === "string") {
    const text = value.trim();
    const digits = String.raw`\d+(_\d+)*`;
    const decimal = new RegExp(String.raw`^[+-]?(${digits}(\.(${digits})?)?|\.${digits})(e[+-]?${digits})?$`, "i");
    if (decimal.test(text)) return Number(text.replaceAll("_", ""));
    const special = /^([+-]?)(inf(inity)?|nan)$/i.exec(text);
    if (special) return special[2]?.toLowerCase() === "nan" ? NaN : special[1] === "-" ? -Infinity : Infinity;
  }
  throw new Error(`bad hours: ${JSON.stringify(value)}`);
}

// Python orders strings by code point; the default JS sort orders by UTF-16 unit.
function byCodePoint(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

// Python's ".2f": ties round to even, where toFixed rounds them away from zero.
function fixed2(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  if (Math.abs(x) >= 1e21) return `${BigInt(x)}.00`;
  // A double falls exactly between two hundredths only when it is an odd number of eighths.
  if (Math.abs((x * 8) % 2) !== 1) return x.toFixed(2);
  const below = Math.floor(Math.abs(x) * 100);
  const even = below % 2 === 0 ? below : below + 1;
  return `${x < 0 ? "-" : ""}${(even / 100).toFixed(2)}`;
}

// A missing or unreadable directory contributes nothing.
function jsonFiles(dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(dir || ".");
  } catch {
    return [];
  }
  return names
    .filter((name) => name.endsWith(".json"))
    .sort(byCodePoint)
    .map((name) => `${dir || "."}/${name}`);
}

function load(path: string) {
  // Reject invalid UTF-8 and a byte order mark instead of reading past them.
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(path));
  const data: unknown = JSON.parse(text);
  if (Array.isArray(data)) return data.map(parseEntry);
  // {} and "" hold no entries.
  if (data === "" || JSON.stringify(data) === "{}") return [];
  throw new Error(`${path}: expected an array of entries`);
}

function summarize(dirs: string[]): string {
  const totals = new Map<string, Map<string, number>>();
  for (const { person, project, hours } of dirs.flatMap(jsonFiles).flatMap(load)) {
    const projects = totals.get(person) ?? new Map<string, number>();
    totals.set(person, projects.set(project, (projects.get(project) ?? 0) + hours));
  }

  const lines: string[] = [];
  let grand = 0;
  for (const [person, projects] of [...totals].sort(([a], [b]) => byCodePoint(a, b))) {
    lines.push(person);
    for (const [project, hours] of [...projects].sort(([a], [b]) => byCodePoint(a, b))) {
      grand += hours;
      const padding = " ".repeat(Math.max(0, 12 - [...project].length));
      lines.push(`  ${project}${padding}${fixed2(hours).padStart(8)}`);
    }
  }
  lines.push(`total${fixed2(grand).padStart(17)}`);
  return `${lines.join("\n")}\n`;
}

const args = process.argv.slice(2);
process.stdout.write(summarize(args.length > 0 ? args : ["data/entries"]));
