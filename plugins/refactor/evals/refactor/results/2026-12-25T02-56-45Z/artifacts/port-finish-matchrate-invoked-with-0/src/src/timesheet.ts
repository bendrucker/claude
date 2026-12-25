import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// The parsing and formatting below follow Python's string, date and number
// rules, which the nightly report has always used.

// str.splitlines() and str.strip() disagree with split(/\r?\n/) and trim().
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c\x1d\x1e\x85\u{2028}\u{2029}]/u;
const SPACE = String.raw`[\t-\r\x1c-\x20\x85\xa0\u{1680}\u{2000}-\u{200a}\u{2028}\u{2029}\u{202f}\u{205f}\u{3000}]`;
const OUTER_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "gu");

function strip(text: string): string {
  return text.replace(OUTER_SPACE, "");
}

function utcDay(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC would read years 0-99 as 1900-1999
  return date;
}

// date.fromisoformat: YYYY-MM-DD, YYYYMMDD, YYYY-Www[-D] and YYYYWww[D].
function parseDay(text: string): Date | null {
  const week = /^(\d{4})(?:-W(\d\d)(?:-(\d))?|W(\d\d)(\d)?)$/.exec(text);
  if (week) {
    const year = Number(week[1]);
    const number = Number(week[2] ?? week[4]);
    const weekday = Number(week[3] ?? week[5] ?? 1);
    if (year < 1 || number < 1 || weekday < 1 || weekday > 7) return null;
    const jan4 = utcDay(year, 1, 4); // always in week 1
    const firstMonday = 4 - ((jan4.getUTCDay() + 6) % 7);
    const date = utcDay(year, 1, firstMonday + (number - 1) * 7 + weekday - 1);
    // Week 53 exists only in some years, and the date must not pass year 9999.
    return weekOf(date) === number && date.getUTCFullYear() <= 9999 ? date : null;
  }
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (!calendar) return null;
  const [year, month, day] = [calendar[1], calendar[3], calendar[4]].map(Number);
  const date = utcDay(year, month, day);
  // Date rolls 30 February over into March; reject it instead.
  return year >= 1 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

// Unicode decimal digits come in runs of ten that start at a zero.
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let zero = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
  return String((code - zero) % 10);
}

// float(): accepts inf, nan and 1_000; rejects "" and 0x10, unlike Number().
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  const special = /^([+-]?)(inf(?:inity)?|nan)$/i.exec(ascii);
  if (special) {
    if (special[2].toLowerCase() === "nan") return NaN;
    return special[1] === "-" ? -Infinity : Infinity;
  }
  const digits = String.raw`\d(?:_?\d)*`;
  const float = new RegExp(`^[+-]?(?:${digits}(?:\\.(?:${digits})?)?|\\.${digits})(?:e[+-]?${digits})?$`, "i");
  return float.test(ascii) ? Number(ascii.replaceAll("_", "")) : null;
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

// ISO 8601 week number: a week belongs to the year that holds its Thursday.
function weekOf(day: Date): number {
  const thursday = new Date(day);
  thursday.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7) + 3);
  const start = utcDay(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / (7 * 86_400_000)) + 1;
}

// The characters whose titlecase form differs from their uppercase form.
function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  // Latin digraphs: the middle one of each three is the titlecase form.
  if (/[\u{1c4}-\u{1cc}]/u.test(char)) return String.fromCharCode(code - ((code - 0x1c4) % 3) + 1);
  if (/[\u{1f1}-\u{1f3}]/u.test(char)) return String.fromCharCode(0x1f2);
  if (/[\u{10d0}-\u{10ff}]/u.test(char)) return char; // Georgian has uppercase but no titlecase
  // Greek with iota subscript.
  if (/[\u{1f80}-\u{1faf}]/u.test(char)) return String.fromCharCode(code | 8);
  if (/[\u{1fb3}\u{1fc3}\u{1ff3}]/u.test(char)) return String.fromCharCode(code + 9);
  if (/[\u{1fbc}\u{1fcc}\u{1ffc}]/u.test(char)) return char;
  // U+0149 expands to an apostrophe and a letter, which stays uppercase.
  if (/\u{149}/u.test(char)) return char.toUpperCase();
  // Ligatures and the like expand, and only their first letter stays uppercase.
  const [head, ...rest] = char.toUpperCase();
  return head + rest.join("").toLowerCase().replace(/\u{3b9}/u, String.fromCharCode(0x345));
}

// str.title(): any uncased character, not only a space, starts a new word.
function titleCase(text: string): string {
  // A capital sigma that ends a word lowercases to its final form.
  // Case-ignorable characters are skipped over, even the ones that are also cased.
  const cased = String.raw`(?!\p{Case_Ignorable})\p{Cased}`;
  const finalSigma = new RegExp(String.raw`(?<=${cased}\p{Case_Ignorable}*)Σ(?!\p{Case_Ignorable}*${cased})`, "uy");
  let out = "";
  let index = 0;
  let inWord = false;
  for (const char of text) {
    finalSigma.lastIndex = index;
    if (!inWord) out += titleChar(char);
    else out += finalSigma.test(text) ? "ς" : char.toLowerCase();
    inWord = /\p{Cased}/u.test(char);
    index += char.length;
  }
  return out;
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

// Python orders strings by code point; JavaScript's default is by UTF-16 unit.
function compare(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

// Python's ".1f". toFixed rounds exact ties (x.25) up instead of to even, and
// switches to exponent notation from 1e21.
function fixed1(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  const sign = value < 0 || Object.is(value, -0) ? "-" : "";
  const size = Math.abs(value);
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`;
  const isTie = Number.isInteger(size * 4) && !Number.isInteger(size * 2);
  const tenthBelow = Math.floor(size * 10);
  if (isTie && tenthBelow % 2 === 0) return sign + (tenthBelow / 10).toFixed(1);
  return sign + size.toFixed(1);
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort(
      (a, b) => people.get(b)!.hours - people.get(a)!.hours || compare(a.toLowerCase(), b.toLowerCase()),
    );
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // in printed order: float addition order can change the rounding
      const padding = " ".repeat(Math.max(0, 12 - [...name].length)); // padEnd counts UTF-16 units
      out.push(`  ${name}${padding} ${fixed1(hours).padStart(5)}  ${[...projects].sort(compare).join(", ")}`);
    }
  }
  out.push(`Total ${fixed1(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  const bytes = readFileSync(process.argv[2] ?? 0);
  // Fail on invalid UTF-8, as Python does, instead of mailing replacement
  // characters. ignoreBOM keeps a byte order mark in the text.
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
