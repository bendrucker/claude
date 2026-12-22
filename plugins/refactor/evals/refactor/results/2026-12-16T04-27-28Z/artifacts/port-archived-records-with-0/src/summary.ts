// Hours per person and project across one or more entry directories.
// Port of legacy/summary.py; output must stay byte-identical to it.
//
// Deliberately does NOT filter with isEntry: archived months contain string
// hours ("1.5 ") and missing/empty projects, which the Python version accepts
// and counts. Filtering would change the year-end reports.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Compare by Unicode code point, like Python's str ordering (JS's default sort
// compares UTF-16 code units, which differs for astral characters).
function cmp(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0)! - y[i].codePointAt(0)!;
    if (d !== 0) return d;
  }
  return x.length - y.length;
}

function load(dirs: string[]): unknown[] {
  const out: unknown[] = [];
  for (const d of dirs) {
    let names: string[];
    try {
      names = readdirSync(d);
    } catch {
      continue; // Path.glob on a missing directory yields nothing
    }
    for (const name of names.filter((n) => n.endsWith(".json")).sort(cmp)) {
      const data: unknown = JSON.parse(readFileSync(join(d, name), "utf8"));
      if (!Array.isArray(data)) throw new TypeError(`${join(d, name)}: expected a JSON array`);
      out.push(...data);
    }
  }
  return out;
}

// Python's float(): numbers, bools, and numeric strings (surrounding
// whitespace, underscores between digits, inf/infinity/nan).
const D = String.raw`\d(?:_?\d)*`;
const FLOAT_RE = new RegExp(String.raw`^[+-]?(?:(?:${D}(?:\.(?:${D})?)?|\.${D})(?:[eE][+-]?${D})?|inf|infinity|nan)$`, "i");
function pyFloat(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string") {
    const s = v.trim();
    if (FLOAT_RE.test(s)) {
      const sign = s.startsWith("-") ? -1 : 1;
      const body = s.replace(/^[+-]/, "").replace(/_/g, "").toLowerCase();
      if (body === "inf" || body === "infinity") return sign * Infinity;
      if (body === "nan") return NaN;
      return sign * Number(body);
    }
    throw new Error(`could not convert string to float: '${v}'`);
  }
  throw new TypeError(`float() argument must be a string or a real number, not '${v === null ? "NoneType" : typeof v}'`);
}

// Python truthiness for JSON values (used for `e.get("project") or ...`).
function truthy(v: unknown): boolean {
  if (Array.isArray(v)) return v.length > 0;
  if (v && typeof v === "object") return Object.keys(v).length > 0;
  return Boolean(v);
}

// Python's f"{x:.2f}": exact value of the double, rounded half-to-even.
// (Number#toFixed rounds exact ties up, e.g. 0.125 -> "0.13" vs Python "0.12".)
function fixed2(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x < 0 ? "-inf" : "inf";
  const neg = x < 0 || Object.is(x, -0);
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, Math.abs(x));
  const bits = view.getBigUint64(0);
  const expBits = Number((bits >> 52n) & 0x7ffn);
  let mant = bits & 0xfffffffffffffn;
  let exp: number;
  if (expBits === 0) exp = -1074;
  else {
    mant |= 1n << 52n;
    exp = expBits - 1075;
  }
  // value = mant * 2^exp; want n = round_half_even(value * 100)
  let n: bigint;
  const scaled = mant * 100n;
  if (exp >= 0) n = scaled << BigInt(exp);
  else {
    const den = 1n << BigInt(-exp);
    n = scaled / den;
    const rem2 = (scaled % den) * 2n;
    if (rem2 > den || (rem2 === den && n % 2n === 1n)) n += 1n;
  }
  const s = n.toString().padStart(3, "0");
  return `${neg ? "-" : ""}${s.slice(0, -2)}.${s.slice(-2)}`;
}

// Python's str alignment counts code points, not UTF-16 units.
const len = (s: string) => [...s].length;
const ljust = (s: string, w: number) => s + " ".repeat(Math.max(0, w - len(s)));
const rjust = (s: string, w: number) => " ".repeat(Math.max(0, w - len(s))) + s;

function str(v: unknown): string {
  if (typeof v === "string") return v;
  throw new TypeError(`expected a string, got ${JSON.stringify(v)}`);
}

export function summary(argv: string[]): string {
  const dirs = argv.length > 0 ? argv : ["data/entries"];
  const totals = new Map<string, Map<string, number>>();
  for (const raw of load(dirs)) {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new TypeError("entry is not an object");
    const e = raw as Record<string, unknown>;
    if (!("person" in e)) throw new Error("KeyError: 'person'");
    const person = str(e.person);
    const project = truthy(e.project) ? str(e.project) : "unassigned";
    if (!("hours" in e)) throw new Error("KeyError: 'hours'");
    const hours = pyFloat(e.hours);
    let byProject = totals.get(person);
    if (!byProject) totals.set(person, (byProject = new Map()));
    byProject.set(project, (byProject.get(project) ?? 0) + hours);
  }
  let out = "";
  let grand = 0;
  for (const person of [...totals.keys()].sort(cmp)) {
    out += `${person}\n`;
    const byProject = totals.get(person)!;
    for (const project of [...byProject.keys()].sort(cmp)) {
      const hours = byProject.get(project)!;
      grand += hours;
      out += `  ${ljust(project, 12)}${rjust(fixed2(hours), 8)}\n`;
    }
  }
  out += `total${rjust(fixed2(grand), 17)}\n`;
  return out;
}

if (import.meta.main) {
  try {
    process.stdout.write(summary(process.argv.slice(2)));
  } catch (err) {
    process.stderr.write(`summary: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
}
