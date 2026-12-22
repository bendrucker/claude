// Hours per person and project across one or more entry directories.
// Port of legacy/summary.py; output is byte-for-byte identical.
//
// Entries are NOT checked with isEntry: archived months (data/archive) hold
// string hours such as "1.5 " and missing or empty projects, which the
// summary has always accepted. Hours are parsed with Python float() rules and
// a falsy project counts as "unassigned".
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/** Code-point order, matching Python's str comparison. */
function compare(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!;
    if (d !== 0) return d;
  }
  return x.length - y.length;
}

/** Sorted *.json paths in dir, like sorted(Path(dir).glob("*.json")). */
function jsonFiles(dir: string): string[] {
  try {
    if (!statSync(dir).isDirectory()) return [];
  } catch {
    return [];
  }
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort(compare)
    .map((name) => join(dir, name));
}

function* load(dirs: string[]): Generator<unknown> {
  for (const dir of dirs) {
    for (const path of jsonFiles(dir)) {
      const data: unknown = JSON.parse(readFileSync(path, "utf8"));
      if (!Array.isArray(data)) throw new Error(`${path}: expected a JSON array of entries`);
      yield* data;
    }
  }
}

// Python float() string grammar: optional whitespace, sign, decimal with
// optional single underscores between digits, exponent, or inf/nan.
const DIGITS = String.raw`\d(?:_?\d)*`;
const FLOAT_RE = new RegExp(
  String.raw`^[+-]?(?:(?:${DIGITS}(?:\.(?:${DIGITS})?)?|\.${DIGITS})(?:[eE][+-]?${DIGITS})?|inf(?:inity)?|nan)$`,
  "i",
);

/** Python float(value) for the JSON value types an entry can hold. */
function toFloat(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string") {
    const s = value.trim();
    if (FLOAT_RE.test(s)) {
      const t = s.replaceAll("_", "").toLowerCase();
      const sign = t.startsWith("-") ? -1 : 1;
      const body = t.replace(/^[+-]/, "");
      if (body.startsWith("inf")) return sign * Infinity;
      if (body === "nan") return NaN;
      return Number(t);
    }
  }
  throw new Error(`could not convert hours to float: ${JSON.stringify(value)}`);
}

/** Python truthiness for a JSON value. */
function truthy(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object" && value !== null) return Object.keys(value).length > 0;
  return Boolean(value);
}

/** Python f"{x:{width}.2f}": exact value, round half to even. */
function fixed2(x: number, width: number): string {
  let s: string;
  if (Number.isNaN(x)) s = "nan";
  else if (!Number.isFinite(x)) s = x < 0 ? "-inf" : "inf";
  else {
    const view = new DataView(new ArrayBuffer(8));
    view.setFloat64(0, x);
    const bits = view.getBigUint64(0);
    const negative = bits >> 63n === 1n;
    const exp = Number((bits >> 52n) & 0x7ffn);
    const frac = bits & ((1n << 52n) - 1n);
    const mant = exp === 0 ? frac : frac | (1n << 52n);
    const shift = (exp === 0 ? 1 : exp) - 1075; // |x| = mant * 2^shift
    let cents: bigint;
    if (shift >= 0) cents = (mant << BigInt(shift)) * 100n;
    else {
      const den = 1n << BigInt(-shift);
      const num = mant * 100n;
      cents = num / den;
      const twice = (num % den) * 2n;
      if (twice > den || (twice === den && cents % 2n === 1n)) cents += 1n;
    }
    const digits = cents.toString().padStart(3, "0");
    s = `${negative ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
  }
  return s.padStart(width);
}

function padEnd(s: string, width: number): string {
  return s + " ".repeat(Math.max(0, width - [...s].length));
}

export function summary(dirs: string[]): string {
  const totals = new Map<string, Map<string, number>>();
  for (const value of load(dirs)) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new Error(`entry is not an object: ${JSON.stringify(value)}`);
    }
    const e = value as Record<string, unknown>;
    if (!("person" in e)) throw new Error("entry has no person");
    if (typeof e.person !== "string") throw new Error(`person is not a string: ${JSON.stringify(e.person)}`);
    const project = truthy(e.project) ? e.project : "unassigned";
    if (typeof project !== "string") throw new Error(`project is not a string: ${JSON.stringify(project)}`);
    if (!("hours" in e)) throw new Error("entry has no hours");
    const hours = toFloat(e.hours);
    let byProject = totals.get(e.person);
    if (!byProject) totals.set(e.person, (byProject = new Map()));
    byProject.set(project, (byProject.get(project) ?? 0) + hours);
  }
  let out = "";
  let grand = 0;
  for (const person of [...totals.keys()].sort(compare)) {
    out += `${person}\n`;
    const byProject = totals.get(person)!;
    for (const project of [...byProject.keys()].sort(compare)) {
      const hours = byProject.get(project)!;
      grand += hours;
      out += `  ${padEnd(project, 12)}${fixed2(hours, 8)}\n`;
    }
  }
  out += `total${fixed2(grand, 17)}\n`;
  return out;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  try {
    process.stdout.write(summary(args.length > 0 ? args : ["data/entries"]));
  } catch (err) {
    process.stderr.write(`summary: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
}
