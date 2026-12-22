import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// Exports have always been read with Python's text rules, which differ from
// JavaScript's: form feeds and other separators end a line, and a byte order
// mark is not whitespace (so a first line that starts with one is skipped).
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/;
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const OUTER_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");

function strip(text: string): string {
  return text.replace(OUTER_SPACE, "");
}

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const rawLine of text.split(LINE_BREAK)) {
    const line = strip(rawLine);
    if (line === "" || line.startsWith("#")) continue;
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

function utcDate(year: number, month: number, dayOfMonth: number): Date {
  const day = new Date(0);
  day.setUTCFullYear(year, month - 1, dayOfMonth); // unlike Date.UTC, leaves years below 100 alone
  return day;
}

/** Monday of the given ISO week; January 4th is always in week 1. */
function mondayOf(isoYear: number, week: number): Date {
  const jan4 = utcDate(isoYear, 1, 4);
  return new Date(jan4.getTime() + ((week - 1) * 7 - ((jan4.getUTCDay() + 6) % 7)) * DAY_MS);
}

/** An ISO 8601 calendar date or week date, with or without dashes. Null when no such day exists. */
function parseDay(text: string): Date | null {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const [year, month, dayOfMonth] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const day = utcDate(year, month, dayOfMonth);
    // An impossible day such as February 30th rolls over into another month.
    return year > 0 && day.getUTCMonth() === month - 1 && day.getUTCDate() === dayOfMonth ? day : null;
  }
  const weekDate = /^(\d{4})(-?)W(\d\d)(?:\2([1-7]))?$/.exec(text);
  if (weekDate) {
    const [year, week, weekday] = [weekDate[1], weekDate[3], weekDate[4] ?? 1].map(Number);
    const monday = mondayOf(year, week);
    const day = new Date(monday.getTime() + (weekday - 1) * DAY_MS);
    return year > 0 && weekOf(monday) === week && day.getUTCFullYear() <= 9999 ? day : null;
  }
  return null;
}

const DIGITS = "\\d+(?:_\\d+)*";
const DECIMAL = new RegExp(`^[+-]?(?:${DIGITS}\\.?(?:${DIGITS})?|\\.${DIGITS})(?:e[+-]?${DIGITS})?$`, "i");
const NON_FINITE = /^([+-]?)(?:(inf(?:inity)?)|nan)$/i;

/** A decimal number in any script's digits. Null for anything else, including an empty field. */
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, asciiDigit);
  if (DECIMAL.test(ascii)) return Number(ascii.replaceAll("_", ""));
  const nonFinite = NON_FINITE.exec(ascii);
  if (!nonFinite) return null;
  if (!nonFinite[2]) return NaN;
  return nonFinite[1] === "-" ? -Infinity : Infinity;
}

/** Unicode encodes each script's digits as a consecutive run from zero to nine. */
function asciiDigit(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

/** ISO 8601 week number: weeks start on Monday and belong to the year of their Thursday. */
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (3 - ((day.getUTCDay() + 6) % 7)) * DAY_MS);
  const newYear = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - newYear.getTime()) / DAY_MS / 7) + 1;
}

/** Capitalizes every letter that does not follow another letter: "data-eng" becomes "Data-Eng". */
function titleCase(text: string): string {
  const lowered = text.toLowerCase(); // lowered whole, because a final sigma depends on its neighbors
  let out = "";
  let offset = 0;
  let afterLetter = false;
  for (const char of text) {
    const end = offset + char.toLowerCase().length;
    out += afterLetter ? lowered.slice(offset, end) : capitalize(char);
    offset = end;
    afterLetter = /\p{Cased}/u.test(char);
  }
  return out;
}

function capitalize(char: string): string {
  if (/[\u10d0-\u10ff]/.test(char)) return char; // Georgian capitals are only for all-caps text
  const [first, ...rest] = char.toUpperCase(); // "ß" uppercases to "SS"
  return first + rest.join("").toLowerCase();
}

/** Orders by code point. The default sort orders by UTF-16 unit, which puts emoji too early. */
function compareText(a: string, b: string): number {
  const [left, right] = [Array.from(a), Array.from(b)];
  for (let i = 0; i < left.length && i < right.length; i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

/** One decimal place, with exact ties going to the even digit (0.25 is "0.2"), where toFixed rounds up. */
function formatHours(hours: number): string {
  if (Number.isNaN(hours)) return "nan";
  const sign = hours < 0 || Object.is(hours, -0) ? "-" : "";
  const size = Math.abs(hours);
  if (size === Infinity) return `${sign}inf`;
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`; // toFixed switches to exponents here
  // Only .25 and .75 are exact ties, and .75 already rounds up to the even digit.
  return sign + (size % 1 === 0.25 ? size.toFixed(2).slice(0, -1) : size.toFixed(1));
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

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort(
      (a, b) => people.get(b)!.hours - people.get(a)!.hours || compareText(a.toLowerCase(), b.toLowerCase()),
    );
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // in printed order: floating-point sums depend on it
      const padding = " ".repeat(Math.max(0, 12 - Array.from(name).length));
      out.push(`  ${name}${padding} ${formatHours(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on a corrupt export instead of mailing out replacement characters.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
