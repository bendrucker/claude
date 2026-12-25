import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// The helpers below reproduce the Python string, date and number rules of
// legacy/timesheet.py, which differ from the JavaScript built-ins.

// str.splitlines() boundaries. Zl and Zp are the Unicode line and paragraph separators.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\p{Zl}\p{Zp}]/u;

// str.isspace() characters. Unlike String.trim(), this keeps a byte order mark.
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const LEADING_SPACE = new RegExp(`^${SPACE}+`);
const NOT_SPACE = new RegExp(`(?!${SPACE})[^]`);

function strip(text: string): string {
  const start = text.search(NOT_SPACE);
  if (start < 0) return "";
  let end = text.length;
  while (!NOT_SPACE.test(text[end - 1])) end--;
  return text.slice(start, end);
}

const DIGITS = "\\d(?:_?\\d)*";
const FLOAT = new RegExp(
  `^[+-]?(?:inf(?:inity)?|nan|(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?)$`,
  "i",
);

// Decimal digits come in contiguous runs of ten that start at zero.
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let first = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(first - 1))) first--;
  return String((code - first) % 10);
}

// float(): any Unicode decimal digit, underscores between digits, inf and nan.
function parseHours(text: string): number | undefined {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  if (!FLOAT.test(ascii)) return undefined;
  const sign = ascii.startsWith("-") ? -1 : 1;
  const body = ascii.replace(/^[+-]/, "").toLowerCase();
  if (body === "nan") return NaN;
  if (body.startsWith("inf")) return sign * Infinity;
  return sign * Number(body.replaceAll("_", ""));
}

function utcDate(year: number, month: number, dayOfMonth: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, dayOfMonth); // Date.UTC() remaps years 0-99
  return date;
}

// ISO 8601: weeks start on Monday, and week 1 holds the year's first Thursday.
function isoWeek(day: Date): { year: number; week: number } {
  const thursday = new Date(day.getTime());
  thursday.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7) + 3);
  const year = thursday.getUTCFullYear();
  const dayOfYear = (thursday.getTime() - utcDate(year, 1, 1).getTime()) / 86_400_000;
  return { year, week: Math.floor(dayOfYear / 7) + 1 };
}

// date.fromisoformat(): YYYY-MM-DD, YYYYMMDD, YYYY-Www[-D] and YYYYWww[D].
function parseDay(text: string): Date | undefined {
  const calendar = /^([0-9]{4})(-?)([0-9]{2})\2([0-9]{2})$/.exec(text);
  if (calendar) {
    const [year, month, dayOfMonth] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const day = utcDate(year, month, dayOfMonth);
    const exists = day.getUTCMonth() === month - 1 && day.getUTCDate() === dayOfMonth;
    return year >= 1 && exists ? day : undefined;
  }
  const weekDate = /^([0-9]{4})(-?)W([0-9]{2})(?:\2([0-9]))?$/.exec(text);
  if (!weekDate) return undefined;
  const year = Number(weekDate[1]);
  const week = Number(weekDate[3]);
  const weekday = Number(weekDate[4] ?? 1);
  if (year < 1 || week < 1 || weekday < 1 || weekday > 7) return undefined;
  const day = utcDate(year, 1, 4); // always in week 1
  day.setUTCDate(4 - ((day.getUTCDay() + 6) % 7) + (week - 1) * 7 + weekday - 1);
  const actual = isoWeek(day);
  const inRange = day.getUTCFullYear() >= 1 && day.getUTCFullYear() <= 9999;
  return actual.year === year && actual.week === week && inRange ? day : undefined;
}

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of text.split(LINE_BREAK)) {
    if (strip(line) === "" || line.replace(LEADING_SPACE, "").startsWith("#")) continue;
    const fields = line.split(",").map(strip);
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    const day = parseDay(dayText);
    const hours = parseHours(hoursText);
    if (day === undefined || hours === undefined) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

// Characters whose titlecase form is not their uppercase form.
function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  // Croatian digraphs: each group of three shares its middle, titlecase form.
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(0x1c5 + 3 * Math.floor((code - 0x1c4) / 3));
  if (code >= 0x1f1 && code <= 0x1f3) return String.fromCodePoint(0x1f2);
  // Georgian Mkhedruli has no titlecase.
  if (code >= 0x10d0 && code <= 0x10ff) return char;
  // Greek with iota subscript.
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCodePoint(code | 8);
  if (code === 0x1fb3 || code === 0x1fc3 || code === 0x1ff3) return String.fromCodePoint(code + 9);
  if (code === 0x1fbc || code === 0x1fcc || code === 0x1ffc) return char;
  const upper = char.toUpperCase();
  // Multi-letter expansions (such as sharp s and ligatures) capitalize only the first letter.
  const [first, ...rest] = upper;
  // An uncased first letter (the apostrophe of U+0149) leaves the capital after it.
  if (rest.length === 0 || !/\p{Cased}/u.test(first)) return upper;
  const tail = rest.join("");
  // A trailing capital iota (U+0399) stays a combining subscript (U+0345).
  if (tail.endsWith("Ι")) return first + tail.slice(0, -1) + "ͅ";
  return first + tail.toLowerCase();
}

// str.title(): a letter is capitalized when it does not follow a cased letter,
// so "data-eng" becomes "Data-Eng" and "o'brien" becomes "O'Brien".
function titleCase(text: string): string {
  let out = "";
  let afterCased = false;
  let index = 0;
  for (const char of text) {
    if (!afterCased) out += titleChar(char);
    else if (char === "Σ") {
      // Capital sigma takes its final form after a cased letter and not before one,
      // looking past case-ignorable characters on both sides.
      const before = [...text.slice(0, index)].reverse().find((c) => !/\p{Case_Ignorable}/u.test(c));
      const after = [...text.slice(index + 1)].find((c) => !/\p{Case_Ignorable}/u.test(c));
      const final = /\p{Cased}/u.test(before ?? "") && !/\p{Cased}/u.test(after ?? "");
      out += final ? "ς" : "σ";
    } else out += char.toLowerCase();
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

// Python orders strings by code point; UTF-8 bytes sort the same way.
function compareText(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

// format(value, ".1f"): exact ties round to even, unlike toFixed().
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  if (Object.is(value, -0)) return "-0.0";
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.0`;
  // x.25 is the only tie that toFixed() rounds the other way.
  if (Math.abs(value % 1) === 0.25) return `${value < 0 ? "-" : ""}${Math.trunc(Math.abs(value))}.2`;
  return value.toFixed(1);
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort((a, b) => {
      const [first, second] = [people.get(a)!.hours, people.get(b)!.hours];
      if (first > second) return -1;
      if (first < second) return 1;
      return compareText(a.toLowerCase(), b.toLowerCase());
    });
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // in printed order: float addition depends on it
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  const bytes = readFileSync(process.argv[2] ?? 0);
  // Like Python: reject invalid UTF-8 and keep a byte order mark.
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
