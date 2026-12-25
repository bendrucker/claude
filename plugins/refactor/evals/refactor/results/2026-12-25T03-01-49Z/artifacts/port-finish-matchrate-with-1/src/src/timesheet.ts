import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// The characters that end a line or count as whitespace in the exports. This is
// wider than /\r?\n/ and differs from String.trim(), which also strips a BOM.
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c-\\x1e\\x85\\u2028\\u2029]");
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const OUTER_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");
const strip = (text: string): string => text.replace(OUTER_SPACE, "");

const DIGITS = "\\p{Nd}(?:_?\\p{Nd})*";
const NUMBER = new RegExp(
  `^[+-]?(?:(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?|inf(?:inity)?|nan)$`,
  "iu",
);

// Unicode decimal digits come in contiguous runs of ten, starting at zero.
function asciiDigit(digit: string): string {
  const code = digit.codePointAt(0)!;
  let offset = 0;
  while (/\p{Nd}/u.test(String.fromCodePoint(code - offset - 1))) offset++;
  return String(offset % 10);
}

function parseHours(text: string): number | null {
  if (!NUMBER.test(text)) return null;
  const plain = text.replaceAll("_", "").replace(/\p{Nd}/gu, asciiDigit).toLowerCase();
  if (plain.endsWith("nan")) return NaN;
  if (plain.includes("inf")) return plain.startsWith("-") ? -Infinity : Infinity;
  return Number(plain);
}

// Date.UTC() would read years 0-99 as 1900-1999.
function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

function weekOf(day: Date): number {
  // ISO 8601: a week belongs to the year that holds its Thursday.
  const thursday = new Date(day.getTime() + (4 - (day.getUTCDay() || 7)) * DAY_MS);
  const start = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / (7 * DAY_MS)) + 1;
}

// Accepts YYYY-MM-DD, YYYYMMDD, and ISO week dates (YYYY-Www[-D], YYYYWww[D]).
function parseDate(text: string): Date | null {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const [year, month, day] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const date = utcDate(year, month, day);
    const valid = year > 0 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
    return valid ? date : null;
  }
  const weekDate = /^(\d{4})(-?)W(\d\d)(?:\2([1-7]))?$/.exec(text);
  if (!weekDate) return null;
  const [year, week, weekday] = [weekDate[1], weekDate[3], weekDate[4] ?? "1"].map(Number);
  const jan4 = utcDate(year, 1, 4); // always in week 1
  const monday = jan4.getTime() - ((jan4.getUTCDay() || 7) - 1) * DAY_MS;
  const date = new Date(monday + ((week - 1) * 7 + weekday - 1) * DAY_MS);
  const lastWeek = weekOf(utcDate(year, 12, 28)); // always in the last week
  const inRange = date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999;
  return year > 0 && week >= 1 && week <= lastWeek && inRange ? date : null;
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
    const day = parseDate(dayText);
    const hours = parseHours(hoursText);
    if (day === null || hours === null) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

// A letter is capitalized when it follows an uncased character, so
// "data-eng" becomes "Data-Eng" and "r&d" becomes "R&D".
function titleCase(text: string): string {
  return text.replace(/\p{Cased}+/gu, (run) => {
    const first = String.fromCodePoint(run.codePointAt(0)!);
    const upper = first.toUpperCase();
    const rest = run.toLowerCase().slice(first.toLowerCase().length);
    return upper.charAt(0) + upper.slice(1).toLowerCase() + rest;
  });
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

// Code point order, not locale order: "zoe" sorts before "Łukasz".
function compare(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

// One decimal place with ties going to the even digit: 2.25 is "2.2", where
// toFixed() alone gives "2.3". Ties only occur at .25 and .75.
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.0`;
  if (Math.abs(value % 1) === 0.25) return (value - Math.sign(value) * 0.05).toFixed(1);
  return value.toFixed(1);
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
      total += hours; // in printed order, so float rounding is stable
      const padding = " ".repeat(Math.max(0, 12 - [...name].length)); // padEnd() counts UTF-16 units
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(compare).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Invalid UTF-8 must fail the run rather than mail replacement characters.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
