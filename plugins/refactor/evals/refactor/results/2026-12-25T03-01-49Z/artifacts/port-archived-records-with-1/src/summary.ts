// Hours per person and project across one or more entry directories.
import { readdirSync, readFileSync } from "node:fs";

// Records are deliberately not filtered through isEntry: archived years store hours as
// strings and leave project empty or missing, and all of those count toward the totals.
type Stored = { person?: unknown; project?: unknown; hours?: unknown };

// Code point order (UTF-8 byte order), not the UTF-16 order of a bare sort().
const byCodePoint = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function* load(dirs: string[]): Generator<Stored> {
  for (const d of dirs) {
    const dir = d || ".";
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch {
      continue; // a missing or unreadable directory contributes nothing
    }
    for (const name of names.filter((n) => n.endsWith(".json")).sort(byCodePoint)) {
      const data: unknown = JSON.parse(utf8.decode(readFileSync(`${dir}/${name}`)));
      if (Array.isArray(data)) yield* data;
      else if (data !== "" && JSON.stringify(data) !== "{}") throw new TypeError(`${dir}/${name}: not a list of entries`);
    }
  }
}

const SPACE = "[\\t-\\r \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]*";
const DIGITS = "\\d(?:_?\\d)*";
const FLOAT = new RegExp(
  `^${SPACE}([+-]?(?:(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?|inf(?:inity)?|nan))${SPACE}$`,
  "i",
);

// Accepts what Python's float() accepts, apart from non-ASCII digits.
function toHours(value: unknown): number {
  if (typeof value === "number" || typeof value === "boolean") return Number(value);
  const text = typeof value === "string" ? FLOAT.exec(value)?.[1] : undefined;
  if (text === undefined) throw new TypeError(`invalid hours: ${JSON.stringify(value)}`);
  if (/inf/i.test(text)) return text.startsWith("-") ? -Infinity : Infinity;
  return Number(text.replaceAll("_", ""));
}

// Python's ".2f".
function fixed2(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  if (Math.abs(x) >= 1e21) return `${BigInt(x)}.00`; // toFixed switches to exponent notation
  // toFixed rounds exact ties away from zero; Python rounds them to even.
  // The only exact ties at two decimals are the odd eighths.
  if (Number.isInteger(x * 8) && (x * 8) % 2 !== 0) {
    const below = Math.floor(x * 100);
    return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
  }
  return x.toFixed(2);
}

function main(argv: string[]) {
  const totals = new Map<string, Map<string, number>>();
  for (const e of load(argv.length ? argv : ["data/entries"])) {
    const person = e.person;
    const project = e.project || "unassigned";
    if (typeof person !== "string" || typeof project !== "string") {
      throw new TypeError(`invalid entry: ${JSON.stringify(e)}`);
    }
    let projects = totals.get(person);
    if (!projects) totals.set(person, (projects = new Map()));
    projects.set(project, (projects.get(project) ?? 0) + toHours(e.hours));
  }

  let grand = 0;
  let out = "";
  for (const [person, projects] of [...totals].sort(([a], [b]) => byCodePoint(a, b))) {
    out += `${person}\n`;
    for (const [project, hours] of [...projects].sort(([a], [b]) => byCodePoint(a, b))) {
      grand += hours;
      const pad = " ".repeat(Math.max(0, 12 - [...project].length)); // width in code points
      out += `  ${project}${pad}${fixed2(hours).padStart(8)}\n`;
    }
  }
  process.stdout.write(`${out}total${fixed2(grand).padStart(17)}\n`);
}

main(process.argv.slice(2));
