import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// The helpers below follow Python's rules, which finance's reports were built on.

// str.splitlines() and str.strip(). Unlike String.trim(), strip() keeps a BOM.
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\v\\f\\r\\x1c-\\x1e\\x85\\u2028\\u2029]");
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const EDGE_SPACE = new RegExp(`^${SPACE}+|(?<!${SPACE})${SPACE}+$`, "g");

function strip(text: string): string {
  return text.replace(EDGE_SPACE, "");
}

const DAY_MS = 86_400_000;

function utcDay(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC() reads years 0-99 as 1900-1999
  return date;
}

// 0 is Monday.
function weekday(day: Date): number {
  return (day.getUTCDay() + 6) % 7;
}

function weekOneStart(year: number): number {
  const jan4 = utcDay(year, 1, 4);
  return jan4.getTime() - weekday(jan4) * DAY_MS;
}

// ISO week number: a week belongs to the year that holds its Thursday.
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (3 - weekday(day)) * DAY_MS);
  return Math.floor((day.getTime() - weekOneStart(thursday.getUTCFullYear())) / (7 * DAY_MS)) + 1;
}

// date.fromisoformat(): YYYY-MM-DD, YYYYMMDD, YYYY-Www[-D] and YYYYWww[D].
function parseDay(text: string): Date | null {
  const calendar = /^([0-9]{4})(-?)([0-9]{2})\2([0-9]{2})$/.exec(text);
  if (calendar) {
    const [year, month, dayOfMonth] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const date = utcDay(year, month, dayOfMonth);
    const exists = year >= 1 && date.getUTCMonth() === month - 1 && date.getUTCDate() === dayOfMonth;
    return exists ? date : null;
  }
  const iso = /^([0-9]{4})(-?)W([0-9]{2})(?:\2([0-9]))?$/.exec(text);
  if (!iso) return null;
  const [year, week, dayOfWeek] = [iso[1], iso[3], iso[4] ?? "1"].map(Number);
  if (year < 1 || week < 1 || week > 53 || dayOfWeek < 1 || dayOfWeek > 7) return null;
  const date = new Date(weekOneStart(year) + ((week - 1) * 7 + dayOfWeek - 1) * DAY_MS);
  if (week === 53 && weekOf(date) !== 53) return null;
  return date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999 ? date : null;
}

// float() accepts any Unicode decimal digit.
function asciiDigit(digit: string): string {
  let zero = digit.codePointAt(0)!;
  while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
  return String((digit.codePointAt(0)! - zero) % 10);
}

const DIGITS = "\\d(?:_?\\d)*";
const DECIMAL = new RegExp(`^[+-]?(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?$`, "i");

// float(): digit-group underscores, inf and nan are valid; "" and 0x10 are not.
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, asciiDigit);
  if (DECIMAL.test(ascii)) return Number(ascii.replaceAll("_", ""));
  const special = /^([+-]?)(inf|infinity|nan)$/i.exec(ascii);
  if (!special) return null;
  if (special[2].toLowerCase() === "nan") return NaN;
  return special[1] === "-" ? -Infinity : Infinity;
}

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of text.split(LINE_BREAK)) {
    const content = strip(line);
    if (content === "" || content.startsWith("#")) continue;
    const fields = line.split(",").map(strip);
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    const day = parseDay(dayText);
    const hours = parseHours(hoursText);
    if (day === null || hours === null) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

// str.title(): every run of cased characters is capitalized, so "web-ops" is "Web-Ops".
function titleCase(text: string): string {
  return text.replace(/\p{Cased}+/gu, (run) => {
    const first = String.fromCodePoint(run.codePointAt(0)!);
    return titleChar(first) + run.toLowerCase().slice(first.toLowerCase().length);
  });
}

function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  // Four digraphs (U+01C4-01CC and U+01F1-01F3) have a title case distinct from their upper case.
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCharCode(0x1c5 + 3 * Math.floor((code - 0x1c4) / 3));
  if (code >= 0x1f1 && code <= 0x1f3) return String.fromCharCode(0x1f2);
  // One character can upper-case to several ("ß" to "SS"); only the first stays upper.
  const [head, ...rest] = char.toUpperCase();
  return head + rest.join("").toLowerCase();
}

export function summarize(entries: Entry[]): Weeks {
  const weeks: Weeks = new Map();
  for (const { day, person, hours, project } of entries) {
    const week = weekOf(day);
    if (!weeks.has(week)) weeks.set(week, new Map());
    const people = weeks.get(week)!;
    if (!people.has(person)) people.set(person, { hours: 0, projects: new Set() });
    const slot = people.get(person)!;
    slot.hours += hours;
    slot.projects.add(titleCase(project));
  }
  return weeks;
}

// Python orders strings by code point, not by locale or UTF-16 unit.
function byCodePoint(a: string, b: string): number {
  const left = Array.from(a, (c) => c.codePointAt(0)!);
  const right = Array.from(b, (c) => c.codePointAt(0)!);
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return left.length - right.length;
}

// f"{value:.1f}": exact ties round to even, where toFixed() rounds them away from zero.
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.0`; // toFixed() switches to exponents
  // Of the exact ties (.25 and .75), only .25 has its even neighbor toward zero.
  if (Math.abs(value % 1) === 0.25) return (Math.trunc(value * 10) / 10).toFixed(1);
  return value.toFixed(1);
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort(
      (a, b) => people.get(b)!.hours - people.get(a)!.hours || byCodePoint(a.toLowerCase(), b.toLowerCase()),
    );
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // in print order: floating-point sums depend on it
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(byCodePoint).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Invalid UTF-8 must fail the job, and a BOM stays part of the first line.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
