import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Deliberately does not use isEntry: archived data contains string hours
// ("6 "), missing projects and empty projects, which the legacy script
// accepted and counted.

type Raw = { person: string; project?: string | null; hours: unknown };

const cmp = (a: string, b: string) => {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0)! - y[i].codePointAt(0)!;
    if (d) return d;
  }
  return x.length - y.length;
};

// Mirrors Python float(): numbers pass through, strings are trimmed and parsed.
function toFloat(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v !== "string") throw new TypeError(`float() argument must be a string or a number, not '${v}'`);
  const s = v.trim().replace(/(?<=\d)_(?=\d)/g, "");
  if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return Number(s);
  if (/^[+-]?(inf|infinity)$/i.test(s)) return s.startsWith("-") ? -Infinity : Infinity;
  if (/^[+-]?nan$/i.test(s)) return NaN;
  throw new Error(`could not convert string to float: '${v}'`);
}

function* load(dirs: string[]): Generator<Raw> {
  for (const d of dirs) {
    if (!existsSync(d)) continue;
    const files = readdirSync(d).filter((f) => f.endsWith(".json")).sort(cmp);
    for (const f of files) yield* JSON.parse(readFileSync(join(d, f), "utf8")) as Raw[];
  }
}

const pad = (s: string, w: number) => s + " ".repeat(Math.max(0, w - [...s].length));
const num = (n: number, w: number) => {
  const t = Number.isNaN(n) ? "nan" : Number.isFinite(n) ? n.toFixed(2) : n < 0 ? "-inf" : "inf";
  return t.padStart(w);
};

function main(argv: string[]) {
  const dirs = argv.length ? argv : ["data/entries"];
  const totals = new Map<string, Map<string, number>>();
  for (const e of load(dirs)) {
    const projects = totals.get(e.person) ?? new Map<string, number>();
    totals.set(e.person, projects);
    const project = e.project || "unassigned";
    projects.set(project, (projects.get(project) ?? 0) + toFloat(e.hours));
  }
  let grand = 0;
  const out: string[] = [];
  for (const person of [...totals.keys()].sort(cmp)) {
    out.push(person);
    const projects = totals.get(person)!;
    for (const project of [...projects.keys()].sort(cmp)) {
      const hours = projects.get(project)!;
      grand += hours;
      out.push(`  ${pad(project, 12)}${num(hours, 8)}`);
    }
  }
  out.push(`total${num(grand, 17)}`);
  console.log(out.join("\n"));
}

main(process.argv.slice(2));
