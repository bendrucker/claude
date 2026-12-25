import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// The parsing, casing, ordering and rounding rules below reproduce the Python
// script this replaced. JavaScript's built-ins (trim, Number, Date, sort,
// toFixed, padEnd) each differ from it on some input.

const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const EDGE_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c-\\x1e\\x85\\u2028\\u2029]");

const strip = (text: string): string => text.replace(EDGE_SPACE, "");

const DIGITS = "\\p{Nd}(?:_?\\p{Nd})*";
const DECIMAL = new RegExp(`^[+-]?(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:[eE][+-]?${DIGITS})?$`, "u");

// Unicode decimal digits come in contiguous runs of ten that start at zero.
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

function parseHours(text: string): number | null {
  const special = /^([+-]?)(inf|infinity|nan)$/i.exec(text);
  if (special) {
    if (special[2].toLowerCase() === "nan") return NaN;
    return special[1] === "-" ? -Infinity : Infinity;
  }
  if (!DECIMAL.test(text)) return null;
  return Number(text.replaceAll("_", "").replace(/\p{Nd}/gu, digitValue));
}

const DAY_MS = 86_400_000;

// Date.UTC reads years 0-99 as 1900-1999, so set the full year explicitly.
function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

// ISO 8601: a week belongs to the year that holds its Thursday.
function isoWeek(day: Date): { year: number; week: number } {
  const thursday = new Date(day.getTime() + (3 - ((day.getUTCDay() + 6) % 7)) * DAY_MS);
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday.getTime() - utcDate(year, 1, 1).getTime()) / (7 * DAY_MS)) + 1;
  return { year, week };
}

// The forms Python's date.fromisoformat accepts: YYYY-MM-DD, YYYYMMDD,
// YYYY-Www[-D] and YYYYWww[D].
function parseDate(text: string): Date | null {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  const weekly = /^(\d{4})(?:-W(\d\d)(?:-(\d))?|W(\d\d)(\d)?)$/.exec(text);
  let date: Date;
  if (calendar) {
    const [year, month, dayOfMonth] = [calendar[1], calendar[3], calendar[4]].map(Number);
    date = utcDate(year, month, dayOfMonth);
    if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== dayOfMonth) return null;
  } else if (weekly) {
    const year = Number(weekly[1]);
    const week = Number(weekly[2] ?? weekly[4]);
    const weekday = Number(weekly[3] ?? weekly[5] ?? 1);
    if (weekday < 1 || weekday > 7) return null;
    const jan4 = utcDate(year, 1, 4);
    const firstMonday = jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * DAY_MS;
    date = new Date(firstMonday + ((week - 1) * 7 + weekday - 1) * DAY_MS);
    const actual = isoWeek(date);
    if (actual.year !== year || actual.week !== week) return null;
  } else {
    return null;
  }
  const year = date.getUTCFullYear();
  return year >= 1 && year <= 9999 ? date : null;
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

// Code points whose titlecase form is not their uppercase form.
function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  // Latin digraphs sit in upper, title, lower triples.
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(0x1c5 + 3 * Math.floor((code - 0x1c4) / 3));
  if (code >= 0x1f1 && code <= 0x1f3) return String.fromCodePoint(0x1f2);
  // Georgian Mkhedruli has uppercase forms but no titlecase ones.
  if (code >= 0x10d0 && code <= 0x10ff) return char;
  // Greek letters with iota subscript titlecase to a single code point.
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCodePoint(code | 8);
  // "ŉ" uppercases to an apostrophe and "N", and the "N" stays capital.
  if (code === 0x149) return char.toUpperCase();
  if (code === 0x1fb3 || code === 0x1fc3 || code === 0x1ff3) return String.fromCodePoint(code + 9);
  if (code === 0x1fbc || code === 0x1fcc || code === 0x1ffc) return char;
  const [first, ...rest] = char.toUpperCase();
  const tail = rest.join("").toLowerCase();
  // An iota subscript stays a subscript instead of becoming a full iota.
  return first + (rest.at(-1) === "Ι" ? `${tail.slice(0, -1)}ͅ` : tail);
}

// Python's str.title(): a letter is capitalized when the character before it
// has no case, so "o'brien data-eng" becomes "O'Brien Data-Eng".
function titleCase(text: string): string {
  let out = "";
  let afterCased = false;
  let index = 0;
  for (const char of text) {
    if (!afterCased) {
      out += titleChar(char);
    } else if (char === "Σ") {
      const followed = /^\p{Case_Ignorable}*\p{Cased}/u.test(text.slice(index + 1));
      out += followed ? "σ" : "ς";
    } else {
      out += char.toLowerCase();
    }
    afterCased = /\p{Cased}/u.test(char);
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

// Order by code point. The default sort orders by UTF-16 unit and
// localeCompare by locale.
function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

// One decimal place, with exact ties going to the even digit (2.25 is "2.2").
function formatHours(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.0`;
  // Only fractions of .25 and .75 are exactly halfway in binary.
  const fraction = Math.abs(value % 1);
  if (fraction === 0.25 || fraction === 0.75) {
    const whole = Math.abs(Math.trunc(value));
    return `${value < 0 ? "-" : ""}${whole}.${fraction === 0.25 ? 2 : 8}`;
  }
  return value.toFixed(1);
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
      total += hours;
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${name}${padding} ${formatHours(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 and keep a byte order mark, as the Python script did.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
