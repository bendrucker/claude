import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of text.split(LINE_BREAKS)) {
    if (pyStrip(line) === "" || pyLstrip(line).startsWith("#")) continue;
    const fields = line.split(",").map(pyStrip);
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    const day = parseIsoDate(dayText);
    const hours = parseFloatLike(hoursText);
    if (day === null || hours === null) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

// Python's str.strip() whitespace set, which differs from JS trim() (e.g. U+FEFF, U+001C-001F, U+0085).
const PY_SPACE = "\\t\\n\\v\\f\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const pyStrip = (t: string): string => t.replace(new RegExp(`^[${PY_SPACE}]+|[${PY_SPACE}]+$`, "g"), "");
const pyLstrip = (t: string): string => t.replace(new RegExp(`^[${PY_SPACE}]+`), "");

// Python's str.splitlines() boundaries.
const LINE_BREAKS = /\r\n|[\n\r\v\f\x1c\x1d\x1e\x85\u2028\u2029]/;

const daysInMonth = (y: number, m: number): number =>
  m === 2 ? (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;

function utcDate(y: number, m: number, d: number): Date | null {
  if (y < 1 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  const date = new Date(0);
  date.setUTCFullYear(y, m - 1, d);
  return date;
}

// Mirrors Python 3.11+ date.fromisoformat: YYYY-MM-DD, YYYYMMDD, YYYY-Www[-D], YYYYWww[D].
function parseIsoDate(text: string): Date | null {
  let m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(text);
  if (m && (text.length === 8 || /^\d{4}-\d{2}-\d{2}$/.test(text))) return utcDate(+m[1], +m[2], +m[3]);
  m = /^(\d{4})-W(\d{2})(?:-(\d))?$/.exec(text) ?? /^(\d{4})W(\d{2})(\d)?$/.exec(text);
  if (!m) return null;
  const year = +m[1], week = +m[2], dow = m[3] === undefined ? 1 : +m[3];
  if (year < 1 || week < 1 || week > isoWeeksInYear(year) || dow < 1 || dow > 7) return null;
  const jan4 = new Date(0);
  jan4.setUTCFullYear(year, 0, 4);
  const mondayWeek1 = jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * 86_400_000;
  return new Date(mondayWeek1 + ((week - 1) * 7 + dow - 1) * 86_400_000);
}

function isoWeeksInYear(year: number): number {
  const dec28 = new Date(0);
  dec28.setUTCFullYear(year, 11, 28);
  return isoWeek(dec28);
}

// Python's float() accepts any Unicode decimal digit (Nd); map each to its ASCII value.
function asciiDigits(text: string): string {
  return text.replace(/\p{Nd}/gu, (ch) => {
    let start = ch.codePointAt(0)!;
    while (/^\p{Nd}$/u.test(String.fromCodePoint(start - 1))) start--;
    return String(((ch.codePointAt(0)! - start) % 10 + 10) % 10);
  });
}

// Mirrors Python float(): decimal/exponent forms, inf/nan, underscores between digits; no hex, no empty.
function parseFloatLike(text: string): number | null {
  const t = asciiDigits(pyStrip(text));
  const sign = /^[+-]/.test(t) ? (t[0] === "-" ? -1 : 1) : 1;
  const body = t.replace(/^[+-]/, "");
  if (/^inf(inity)?$/i.test(body)) return sign * Infinity;
  if (/^nan$/i.test(body)) return NaN;
  const digits = "\\d+(?:_\\d+)*";
  if (!new RegExp(`^(?:${digits}(?:\\.(?:${digits})?)?|\\.${digits})(?:[eE][+-]?${digits})?$`).test(body)) return null;
  return sign * Number(body.replaceAll("_", ""));
}

// Mirrors Python str.title(): letters after a non-letter are uppercased, other letters lowercased.
function titleCase(text: string): string {
  let prevCased = false;
  let out = "";
  for (const ch of text) {
    const cased = ch.toLowerCase() !== ch.toUpperCase();
    out += cased ? (prevCased ? ch.toLowerCase() : ch.toUpperCase()) : ch;
    prevCased = cased;
  }
  return out;
}

const codepointCompare = (a: string, b: string): number => {
  const x = Array.from(a), y = Array.from(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0)! - y[i].codePointAt(0)!;
    if (d) return d;
  }
  return x.length - y.length;
};

// Python's f"{x:5.1f}": round-half-even on the exact binary value, nan/inf spelled lowercase.
function fixed1(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x < 0 ? "-inf" : "inf";
  if (Object.is(x, -0)) return "-0.0";
  if (Math.abs(x) >= 1e21) return BigInt(x).toString() + ".0";
  let v = x;
  if (Number.isInteger(x * 4) && !Number.isInteger(x * 2)) {
    const lo = Math.floor(x * 10);
    v = (lo % 2 === 0 ? lo : lo + 1) / 10;
  }
  const out = v.toFixed(1);
  return x < 0 && !out.startsWith("-") ? "-" + out : out;
}

const ljust = (s: string, n: number): string => s + " ".repeat(Math.max(0, n - Array.from(s).length));
const rjust = (s: string, n: number): string => " ".repeat(Math.max(0, n - s.length)) + s;

function isoWeek(day: Date): number {
  const d = new Date(day.getTime());
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(0);
  yearStart.setUTCFullYear(d.getUTCFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

export function summarize(entries: Entry[]): Weeks {
  const weeks: Weeks = new Map();
  for (const { day, person, hours, project } of entries) {
    const week = isoWeek(day);
    if (!weeks.has(week)) weeks.set(week, new Map());
    const people = weeks.get(week)!;
    if (!people.has(person)) people.set(person, { hours: 0, projects: new Set() });
    const slot = people.get(person)!;
    slot.hours += hours;
    slot.projects.add(titleCase(project));
  }
  return weeks;
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort(
      (a, b) =>
        people.get(b)!.hours - people.get(a)!.hours ||
        codepointCompare(a.toLowerCase(), b.toLowerCase()),
    );
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours;
      out.push(`  ${ljust(name, 12)} ${rjust(fixed1(hours), 5)}  ${[...projects].sort(codepointCompare).join(", ")}`);
    }
  }
  out.push(`Total ${fixed1(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Python's utf-8 decode keeps a BOM as U+FEFF and rejects invalid bytes.
  const bytes = readFileSync(process.argv[2] ?? 0);
  const hasBom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const decoded = new TextDecoder("utf-8", { fatal: true }).decode(hasBom ? bytes.subarray(3) : bytes);
  const text = hasBom ? "\uFEFF" + decoded : decoded;
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
