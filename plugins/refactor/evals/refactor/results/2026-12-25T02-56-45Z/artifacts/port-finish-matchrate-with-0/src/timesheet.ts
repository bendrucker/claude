import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// This module reproduces the output of the Python script it replaced, so the
// helpers below follow Python's text, number, and date rules rather than JavaScript's.

// What Python's str.strip() removes. Unlike trim(), it keeps U+FEFF (a BOM).
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const LEADING_SPACE = new RegExp(`^${SPACE}+`);
const TRAILING_SPACE = new RegExp(`(?<!${SPACE})${SPACE}+$`);
// Where Python's str.splitlines() breaks: more than \n and \r\n.
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\v\\f\\r\\x1c-\\x1e\\x85\\u2028\\u2029]");

const strip = (text: string): string => text.replace(LEADING_SPACE, "").replace(TRAILING_SPACE, "");

// The forms date.fromisoformat accepts: calendar and ISO week dates, with or without dashes.
// CPython checks only the total length (7, 8, or 10 bytes), so these are not anchored
// at the end: "20260105xx" is read as 2026-01-05.
const CALENDAR_DATE = /^(\d{4})(-?)(\d{2})\2(\d{2})/;
const WEEK_DATE = /^(\d{4})(-?)W(\d{2})/;
const DAY_MS = 86_400_000;

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC would read years 0-99 as 19xx
  return date;
}

const weekday = (day: Date): number => (day.getUTCDay() + 6) % 7; // Monday is 0

function isoWeek(day: Date): { year: number; week: number } {
  const thursday = new Date(day.getTime() + (3 - weekday(day)) * DAY_MS);
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday.getTime() - utcDate(year, 1, 1).getTime()) / (7 * DAY_MS)) + 1;
  return { year, week };
}

function parseDay(text: string): Date | null {
  const length = Buffer.byteLength(text);
  if (length !== 7 && length !== 8 && length !== 10) return null;
  const calendar = CALENDAR_DATE.exec(text);
  if (calendar) {
    const [year, month, dayOfMonth] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const day = utcDate(year, month, dayOfMonth);
    const valid = year >= 1 && day.getUTCMonth() === month - 1 && day.getUTCDate() === dayOfMonth;
    return valid ? day : null;
  }
  const weekDate = WEEK_DATE.exec(text);
  if (!weekDate) return null;
  const [prefix, yearText, dash, weekText] = weekDate;
  let dayOfWeek = 1;
  if (text.length > prefix.length) {
    const rest = text.slice(prefix.length);
    if (!rest.startsWith(dash) || !/^[1-7]/.test(rest.slice(dash.length))) return null;
    dayOfWeek = Number(rest.charAt(dash.length));
  }
  const year = Number(yearText);
  const week = Number(weekText);
  const jan4 = utcDate(year, 1, 4); // always falls in week 1
  const day = new Date(jan4.getTime() + ((week - 1) * 7 + dayOfWeek - 1 - weekday(jan4)) * DAY_MS);
  const actual = isoWeek(day);
  const valid = year >= 1 && actual.year === year && actual.week === week && day.getUTCFullYear() <= 9999;
  return valid ? day : null;
}

// What Python's float() accepts: any Unicode decimal digits, "_" between digits,
// "inf" and "nan", and no empty string or 0x/0b prefixes.
const DIGITS = "\\p{Nd}+(?:_\\p{Nd}+)*";
const FLOAT = new RegExp(
  `^[+-]?(?:(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?|inf(?:inity)?|nan)$`,
  "iu",
);

// Decimal digits are encoded in contiguous runs of ten, each starting at zero.
function asciiDigit(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

function parseHours(text: string): number | null {
  if (!FLOAT.test(text)) return null;
  const plain = text.replace(/\p{Nd}/gu, asciiDigit).replaceAll("_", "").toLowerCase();
  if (plain.endsWith("nan")) return NaN;
  if (plain.includes("inf")) return plain.startsWith("-") ? -Infinity : Infinity;
  return Number(plain);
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

// Python's str.title() uses titlecase mappings, which JavaScript does not expose.
function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  if (code >= 0x10d0 && code <= 0x10ff) return char; // Georgian has no titlecase
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(0x1c5 + 3 * Math.floor((code - 0x1c4) / 3));
  if (code >= 0x1f1 && code <= 0x1f3) return "ǲ";
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCodePoint(code | 8);
  if (code === 0x1fb3 || code === 0x1fc3 || code === 0x1ff3) return String.fromCodePoint(code + 9);
  if (code === 0x1fbc || code === 0x1fcc || code === 0x1ffc) return char;
  const upper = char.toUpperCase();
  if (upper.length === 1 || code === 0x149) return upper;
  if (char.normalize("NFD").includes("ͅ")) return upper.replace(/Ι$/, "ͅ");
  return upper.charAt(0) + upper.slice(1).toLowerCase();
}

const CASED = /\p{Cased}/u;
// A capital sigma ending a word lowercases to the final form.
const FINAL_SIGMA =
  /(?<=(?!\p{Case_Ignorable})\p{Cased}\p{Case_Ignorable}*)Σ(?!\p{Case_Ignorable}*(?!\p{Case_Ignorable})\p{Cased})/uy;

function titleCase(text: string): string {
  let out = "";
  let index = 0;
  let afterCased = false;
  for (const char of text) {
    if (!afterCased) out += titleChar(char);
    else {
      FINAL_SIGMA.lastIndex = index;
      out += FINAL_SIGMA.test(text) ? "ς" : char.toLowerCase();
    }
    afterCased = CASED.test(char);
    index += char.length;
  }
  return out;
}

export function summarize(entries: Entry[]): Weeks {
  const weeks: Weeks = new Map();
  for (const { day, person, hours, project } of entries) {
    const { week } = isoWeek(day);
    if (!weeks.has(week)) weeks.set(week, new Map());
    const people = weeks.get(week)!;
    if (!people.has(person)) people.set(person, { hours: 0, projects: new Set() });
    const slot = people.get(person)!;
    slot.hours += hours;
    slot.projects.add(titleCase(project));
  }
  return weeks;
}

// Python orders strings by code point; sort() and localeCompare() do not.
function byCodePoint(a: string, b: string): number {
  const left = Array.from(a, (c) => c.codePointAt(0)!);
  const right = Array.from(b, (c) => c.codePointAt(0)!);
  for (let i = 0; i < left.length && i < right.length; i++) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return left.length - right.length;
}

// Python's ".1f": exact ties round to even, where toFixed rounds them away from zero.
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.0`; // toFixed switches to exponents here
  const isTie = Number.isInteger(value * 4) && !Number.isInteger(value * 2);
  if (!isTie) return value.toFixed(1);
  const below = Math.floor(value * 10);
  const even = below % 2 === 0 ? below : below + 1;
  return `${value < 0 ? "-" : ""}${(Math.abs(even) / 10).toFixed(1)}`;
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort((a, b) => {
      const [left, right] = [people.get(a)!.hours, people.get(b)!.hours];
      if (left > right) return -1;
      if (left < right) return 1;
      return left === right ? byCodePoint(a.toLowerCase(), b.toLowerCase()) : 0;
    });
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // added in print order, so floating-point rounding matches
      const padding = " ".repeat(Math.max(0, 12 - [...name].length)); // padEnd counts UTF-16 units
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(byCodePoint).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Invalid UTF-8 must fail, not turn into replacement characters; a BOM is kept.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
