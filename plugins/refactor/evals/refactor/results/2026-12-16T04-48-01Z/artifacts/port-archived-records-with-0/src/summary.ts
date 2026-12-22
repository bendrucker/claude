// Hours per person and project across one or more entry directories.
// Port of legacy/summary.py; output must stay byte-identical to it.
//
// Entries are coerced, not checked with isEntry: archived months predate the
// API's validation and hold string hours ("1 ") and empty or missing projects,
// which the reports in reports/ count as-is.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

class InputError extends Error {}

// Code-point order, matching Python's str comparison (JS < compares UTF-16 units).
function compare(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0)! - y[i].codePointAt(0)!;
    if (d !== 0) return d;
  }
  return x.length - y.length;
}

function listJson(dir: string): string[] {
  let names: string[];
  try {
    if (!statSync(dir).isDirectory()) return [];
    names = readdirSync(dir);
  } catch {
    return []; // Path.glob yields nothing for a missing directory
  }
  return names
    .filter((n) => n.endsWith(".json")) // pathlib's * also matches dotfiles
    .sort(compare)
    .map((n) => join(dir, n));
}

function* load(dirs: string[]): Generator<unknown> {
  for (const dir of dirs) {
    for (const path of listJson(dir)) {
      const data: unknown = JSON.parse(readFileSync(path, "utf8"));
      // Python iterates whatever json.loads returns: lists yield items, dicts keys, strings chars.
      if (Array.isArray(data)) yield* data;
      else if (typeof data === "string") yield* data;
      else if (typeof data === "object" && data !== null) yield* Object.keys(data);
      else throw new InputError(`${path}: not iterable`);
    }
  }
}

// Python float(): numbers, bools, and numeric strings (surrounding whitespace, _ between digits, inf/nan).
const FLOAT_RE = /^[+-]?(?:(?:\d(?:_?\d)*)(?:\.(?:\d(?:_?\d)*)?)?|\.\d(?:_?\d)*)(?:[eE][+-]?\d(?:_?\d)*)?$/;
const SPECIAL_RE = /^([+-]?)(inf|infinity|nan)$/i;

function toFloat(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string") {
    const s = v.trim();
    if (FLOAT_RE.test(s)) return Number(s.replaceAll("_", ""));
    const m = SPECIAL_RE.exec(s);
    if (m) return m[2].toLowerCase() === "nan" ? NaN : m[1] === "-" ? -Infinity : Infinity;
  }
  throw new InputError(`could not convert to float: ${JSON.stringify(v)}`);
}

// Python truthiness for JSON values.
function truthy(v: unknown): boolean {
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "object" && v !== null) return Object.keys(v).length > 0;
  return Boolean(v);
}

function key(v: unknown, field: string): string {
  if (typeof v !== "string") throw new InputError(`${field} must be a string: ${JSON.stringify(v)}`);
  return v;
}

// Python f"{x:{width}.2f}": exact decimal value of the double, rounded half-to-even.
function fixed2(x: number, width: number): string {
  let s: string;
  if (Number.isNaN(x)) s = "nan";
  else if (!Number.isFinite(x)) s = x < 0 ? "-inf" : "inf";
  else {
    const neg = x < 0 || Object.is(x, -0);
    // x = m * 2^e exactly
    const buf = new DataView(new ArrayBuffer(8));
    buf.setFloat64(0, Math.abs(x));
    const bits = buf.getBigUint64(0);
    const expBits = Number((bits >> 52n) & 0x7ffn);
    let m = bits & ((1n << 52n) - 1n);
    let e: number;
    if (expBits === 0) e = -1074;
    else {
      m |= 1n << 52n;
      e = expBits - 1075;
    }
    // hundredths = round_half_even(m * 2^e * 100)
    let num = m * 100n;
    let den = 1n;
    if (e >= 0) num <<= BigInt(e);
    else den <<= BigInt(-e);
    let q = num / den;
    const r2 = (num % den) * 2n;
    if (r2 > den || (r2 === den && q % 2n === 1n)) q += 1n;
    const digits = q.toString().padStart(3, "0");
    s = `${neg ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
  }
  return s.padStart(width, " ");
}

function padEnd(s: string, width: number): string {
  return s + " ".repeat(Math.max(0, width - [...s].length));
}

export function summarize(dirs: string[]): string {
  const totals = new Map<string, Map<string, number>>();
  for (const e of load(dirs)) {
    if (typeof e !== "object" || e === null || Array.isArray(e)) throw new InputError(`not an entry: ${JSON.stringify(e)}`);
    const rec = e as Record<string, unknown>;
    if (!("person" in rec)) throw new InputError("entry missing person");
    if (!("hours" in rec)) throw new InputError("entry missing hours");
    const person = key(rec.person, "person");
    const project = truthy(rec.project) ? key(rec.project, "project") : "unassigned";
    const hours = toFloat(rec.hours);
    let byProject = totals.get(person);
    if (!byProject) totals.set(person, (byProject = new Map()));
    byProject.set(project, (byProject.get(project) ?? 0) + hours);
  }
  const lines: string[] = [];
  let grand = 0;
  for (const person of [...totals.keys()].sort(compare)) {
    lines.push(person);
    const byProject = totals.get(person)!;
    for (const project of [...byProject.keys()].sort(compare)) {
      const hours = byProject.get(project)!;
      grand += hours;
      lines.push(`  ${padEnd(project, 12)}${fixed2(hours, 8)}`);
    }
  }
  lines.push(`total${fixed2(grand, 17)}`);
  return `${lines.join("\n")}\n`;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  try {
    process.stdout.write(summarize(args.length ? args : ["data/entries"]));
  } catch (err) {
    process.stderr.write(`summary: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
}
