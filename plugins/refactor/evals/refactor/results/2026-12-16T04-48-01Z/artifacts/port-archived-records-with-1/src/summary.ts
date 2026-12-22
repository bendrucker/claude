// Hours per person and project across one or more entry directories.
// Port of legacy/summary.py; output must stay byte-identical to it.
//
// Entries are deliberately NOT filtered through isEntry: archived months carry
// string hours ("1 ") and missing or empty projects, which the report counts.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Python's str ordering: compare by code point, not UTF-16 unit.
function cmp(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!;
    if (d !== 0) return d;
  }
  return x.length - y.length;
}

function listJson(dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(dir === "" ? "." : dir);
  } catch (err) {
    // pathlib's glob yields nothing for a missing or unreadable directory.
    if (["ENOENT", "ENOTDIR", "EACCES"].includes((err as NodeJS.ErrnoException).code ?? "")) return [];
    throw err;
  }
  return names
    .filter((n) => n.endsWith(".json") && n.length > ".json".length)
    .sort(cmp)
    .map((n) => join(dir, n));
}

// Python's float(): numbers and bools pass through; strings allow surrounding
// whitespace, underscores between digits, and inf/infinity/nan.
function toFloat(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string") {
    const s = v.trim();
    const m = /^([+-]?)(inf|infinity|nan)$/i.exec(s);
    if (m) return m[2]!.toLowerCase() === "nan" ? NaN : m[1] === "-" ? -Infinity : Infinity;
    const d = "\\d(?:_?\\d)*";
    if (new RegExp(`^[+-]?(?:${d}(?:\\.(?:${d})?)?|\\.${d})(?:[eE][+-]?${d})?$`).test(s)) {
      return Number(s.replaceAll("_", ""));
    }
    throw new Error(`could not convert string to float: '${v}'`);
  }
  throw new Error(`float() argument must be a string or a real number, not '${v === null ? "NoneType" : typeof v}'`);
}

// Python truthiness for e.get("project") or "unassigned".
function projectOf(p: unknown): string {
  if (p === undefined || p === null || p === false || p === 0 || p === "") return "unassigned";
  if (Array.isArray(p) && p.length === 0) return "unassigned";
  if (typeof p === "object" && Object.keys(p).length === 0) return "unassigned";
  return String(p);
}

// Pad by code points, as Python's format widths do.
const padEnd = (s: string, w: number) => s + " ".repeat(Math.max(0, w - [...s].length));
const padStart = (s: string, w: number) => " ".repeat(Math.max(0, w - [...s].length)) + s;

// Python's f"{x:W.2f}": round-half-even on the exact binary value.
function fixed2(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x < 0 ? "-inf" : "inf";
  const sign = x < 0 || Object.is(x, -0) ? "-" : "";
  const ax = Math.abs(x);
  if (ax >= 1e21) return `${sign}${BigInt(ax)}.00`;
  const eighths = ax * 8;
  // Exact ties at two decimals are odd multiples of 1/8; JS rounds them up.
  if (Number.isInteger(eighths) && eighths % 2 === 1 && ax < 2 ** 40) {
    let n = Math.floor(ax * 100);
    if (n % 2 === 1) n += 1;
    const s = String(n).padStart(3, "0");
    return `${sign}${s.slice(0, -2)}.${s.slice(-2)}`;
  }
  return sign + ax.toFixed(2);
}

function main(argv: string[]): void {
  const dirs = argv.length > 0 ? argv : ["data/entries"];
  const totals = new Map<string, Map<string, number>>();
  for (const dir of dirs) {
    for (const path of listJson(dir)) {
      for (const e of JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>[]) {
        if (!("person" in e)) throw new Error(`KeyError: 'person' in ${path}`);
        if (!("hours" in e)) throw new Error(`KeyError: 'hours' in ${path}`);
        const person = String(e.person);
        const project = projectOf(e.project);
        const byProject = totals.get(person) ?? new Map<string, number>();
        totals.set(person, byProject);
        byProject.set(project, (byProject.get(project) ?? 0) + toFloat(e.hours));
      }
    }
  }
  const out: string[] = [];
  let grand = 0;
  for (const person of [...totals.keys()].sort(cmp)) {
    out.push(person);
    const byProject = totals.get(person)!;
    for (const project of [...byProject.keys()].sort(cmp)) {
      const hours = byProject.get(project)!;
      grand += hours;
      out.push(`  ${padEnd(project, 12)}${padStart(fixed2(hours), 8)}`);
    }
  }
  out.push(`total${padStart(fixed2(grand), 17)}`);
  process.stdout.write(`${out.join("\n")}\n`);
}

try {
  main(process.argv.slice(2));
} catch (err) {
  process.stderr.write(`summary: ${(err as Error).message}\n`);
  process.exit(1);
}
