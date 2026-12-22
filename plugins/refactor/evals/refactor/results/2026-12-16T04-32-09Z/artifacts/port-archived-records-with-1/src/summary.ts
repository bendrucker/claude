#!/usr/bin/env bun
// Hours per person and project across one or more entry directories.
// Port of legacy/summary.py. Reads entries leniently, as the Python did:
// archived data has string hours and missing/empty projects, so `isEntry`
// (which rejects those) is deliberately not used here.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Raw = Record<string, unknown>;

const byCodePoint = (a: string, b: string) => {
  const x = Array.from(a);
  const y = Array.from(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!;
    if (d) return d;
  }
  return x.length - y.length;
};

// Python float(): accepts numbers, bools, and strings with surrounding
// whitespace, underscores between digits, inf/nan.
function toFloat(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string") {
    const s = v.trim();
    if (/^[+-]?(inf|infinity)$/i.test(s)) return s.startsWith("-") ? -Infinity : Infinity;
    if (/^[+-]?nan$/i.test(s)) return NaN;
    const digits = "\\d+(?:_\\d+)*";
    const re = new RegExp(`^[+-]?(?:${digits}(?:\\.(?:${digits})?)?|\\.${digits})(?:e[+-]?${digits})?$`, "i");
    if (re.test(s)) return Number(s.replaceAll("_", ""));
  }
  throw new Error(`could not convert to float: ${JSON.stringify(v)}`);
}

// Python's format(x, "8.2f"): exact decimal value, ties to even (toFixed ties up).
function fixed2(x: number): string {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? "nan" : x < 0 ? "-inf" : "inf";
  let s = x.toFixed(2);
  const scaled = Math.abs(x) * 100;
  if (Math.abs(x) < 1e21 && Number.isInteger(scaled * 2) && scaled % 1 === 0.5) {
    // exact tie at the third decimal: round half to even
    const down = Math.floor(scaled);
    const n = down % 2 === 0 ? down : down + 1;
    s = `${x < 0 ? "-" : ""}${Math.floor(n / 100)}.${String(n % 100).padStart(2, "0")}`;
  }
  return s;
}

const padStart = (s: string, w: number) => s.padStart(w, " ");
const padEnd = (s: string, w: number) => s + " ".repeat(Math.max(0, w - Array.from(s).length));

function* load(dirs: string[]): Generator<Raw> {
  for (const d of dirs) {
    let names: string[];
    try {
      names = readdirSync(d).filter((n) => n.endsWith(".json") && !n.startsWith("."));
    } catch {
      continue;
    }
    for (const name of names.sort(byCodePoint)) {
      yield* JSON.parse(readFileSync(join(d, name), "utf8")) as Raw[];
    }
  }
}

function main(argv: string[]) {
  const dirs = argv.length ? argv : ["data/entries"];
  const totals = new Map<string, Map<string, number>>();
  for (const e of load(dirs)) {
    const person = e.person as string;
    const project = (e.project as string | null | undefined) || "unassigned";
    const hours = toFloat(e.hours);
    let p = totals.get(person);
    if (!p) totals.set(person, (p = new Map()));
    p.set(project, (p.get(project) ?? 0) + hours);
  }
  let grand = 0;
  const out: string[] = [];
  for (const person of [...totals.keys()].sort(byCodePoint)) {
    out.push(person);
    const projects = totals.get(person)!;
    for (const project of [...projects.keys()].sort(byCodePoint)) {
      const hours = projects.get(project)!;
      grand += hours;
      out.push(`  ${padEnd(project, 12)}${padStart(fixed2(hours), 8)}`);
    }
  }
  out.push(`total${padStart(fixed2(grand), 17)}`);
  process.stdout.write(`${out.join("\n")}\n`);
}

main(process.argv.slice(2));
