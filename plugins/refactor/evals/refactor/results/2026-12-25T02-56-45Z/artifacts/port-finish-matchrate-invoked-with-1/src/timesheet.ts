import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// Python's line boundaries and whitespace differ from JavaScript's. A BOM is not whitespace.
const LINE_BREAK = /\r\n|[\n\v\f\r\x1c-\x1e\x85\u{2028}\u{2029}]/u;
const SPACE = String.raw`[\t-\r\x1c-\x20\x85\xa0\u{1680}\u{2000}-\u{200a}\u{2028}\u{2029}\u{202f}\u{205f}\u{3000}]`;
const LEADING_SPACE = new RegExp(`^${SPACE}+`, "u");
const TRAILING_SPACE = new RegExp(`${SPACE}+$`, "u");

function strip(text: string): string {
  return text.replace(LEADING_SPACE, "").replace(TRAILING_SPACE, "");
}

function utcDate(year: number, month: number, date: number): Date {
  // Date.UTC would read years below 100 as 19xx.
  const day = new Date(0);
  day.setUTCFullYear(year, month - 1, date);
  return day;
}

const DAY_MS = 86_400_000;
const addDays = (day: Date, days: number): Date => new Date(day.getTime() + days * DAY_MS);
const weekday = (day: Date): number => (day.getUTCDay() + 6) % 7; // Monday is 0

/** Accepts what Python's date.fromisoformat accepts: calendar and ISO week dates. */
function parseDate(text: string): Date | null {
  const calendar = /^([0-9]{4})(-?)([0-9]{2})\2([0-9]{2})$/.exec(text);
  if (calendar) {
    const [year, month, date] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const day = utcDate(year, month, date);
    const exists = year >= 1 && day.getUTCMonth() === month - 1 && day.getUTCDate() === date;
    return exists ? day : null;
  }
  const iso = /^([0-9]{4})(-?)W([0-9]{2})(?:\2([0-9]))?$/.exec(text);
  if (!iso) return null;
  const year = Number(iso[1]);
  const week = Number(iso[3]);
  const date = Number(iso[4] ?? 1);
  if (year < 1 || week < 1 || week > 53 || date < 1 || date > 7) return null;
  const jan4 = utcDate(year, 1, 4);
  const day = addDays(jan4, (week - 1) * 7 + date - 1 - weekday(jan4));
  // Week 53 exists only if its Thursday still falls in the same year.
  if (week === 53 && addDays(day, 4 - date).getUTCFullYear() !== year) return null;
  return day.getUTCFullYear() <= 9999 ? day : null;
}

const DIGITS = String.raw`[0-9](?:_?[0-9])*`;
const FLOAT = new RegExp(
  String.raw`^[+-]?(?:inf(?:inity)?|nan|(?:${DIGITS}(?:\.(?:${DIGITS})?)?|\.${DIGITS})(?:e[+-]?${DIGITS})?)$`,
  "i",
);

// Decimal digits of every script come in contiguous runs that start at zero.
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let zero = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
  return String((code - zero) % 10);
}

/** Accepts what Python's float() accepts, unlike Number(), which reads "" as 0 and allows "0x10". */
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  if (!FLOAT.test(ascii)) return null;
  if (/nan/i.test(ascii)) return NaN;
  if (/inf/i.test(ascii)) return ascii.startsWith("-") ? -Infinity : Infinity;
  return Number(ascii.replaceAll("_", ""));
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

/** ISO 8601 week number: the week belongs to the year that holds its Thursday. */
function weekOf(day: Date): number {
  const thursday = addDays(day, 3 - weekday(day));
  const jan1 = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - jan1.getTime()) / DAY_MS / 7) + 1;
}

/** Python's titlecase mapping of one character, which JavaScript does not provide. */
function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  // The digraphs at U+01C4 to U+01CC and U+01F1 to U+01F3 have a dedicated titlecase form.
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCharCode(0x1c5 + 3 * Math.floor((code - 0x1c4) / 3));
  if (code >= 0x1f1 && code <= 0x1f3) return String.fromCharCode(0x1f2);
  // Georgian letters are their own titlecase.
  if (code >= 0x10d0 && code <= 0x10ff) return char;
  // Greek letters with iota subscript keep it as a subscript.
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCharCode(code | 8);
  if (code === 0x1fb3 || code === 0x1fc3 || code === 0x1ff3) return String.fromCharCode(code + 9);
  if (code === 0x1fbc || code === 0x1fcc || code === 0x1ffc) return char;
  const upper = char.toUpperCase();
  if (upper.length === 1) return upper;
  if (code >= 0x1fb0 && code <= 0x1fff && upper.endsWith(String.fromCharCode(0x399))) {
    return upper.slice(0, -1) + String.fromCharCode(0x345);
  }
  // Ligatures expand: capitalize the first cased letter only.
  return upper.replace(/(\p{Cased})(.*)/su, (_, first: string, rest: string) => first + rest.toLowerCase());
}

const isCased = (char: string): boolean => /\p{Cased}/u.test(char);
const isIgnorable = (char: string): boolean => /\p{Case_Ignorable}/u.test(char);

/** Python's lowercase of chars[i]. Σ ends a word if a cased letter comes before it and none after. */
function lowerAt(chars: string[], i: number): string {
  if (chars[i] !== "Σ") return chars[i].toLowerCase();
  let before = i - 1;
  while (before >= 0 && isIgnorable(chars[before])) before--;
  let after = i + 1;
  while (after < chars.length && isIgnorable(chars[after])) after++;
  const final = before >= 0 && isCased(chars[before]) && !(after < chars.length && isCased(chars[after]));
  return final ? "ς" : "σ";
}

function lowerCase(text: string): string {
  const chars = [...text];
  return chars.map((_, i) => lowerAt(chars, i)).join("");
}

/** Python's str.title(): a new word starts after any uncased character, not only after a space. */
function titleCase(text: string): string {
  const chars = [...text];
  return chars.map((char, i) => (i > 0 && isCased(chars[i - 1]) ? lowerAt(chars, i) : titleChar(char))).join("");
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

/** Orders strings by code point, as Python does, not by locale or UTF-16 unit. */
function compare(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

/** Python's "{:.1f}": exact ties round to even, where toFixed rounds them away from zero. */
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  const sign = value < 0 || Object.is(value, -0) ? "-" : "";
  const size = Math.abs(value);
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`;
  // Only odd multiples of 0.25 are exact ties at one decimal.
  if ((size * 4) % 2 === 1) {
    const down = Math.floor(size * 10);
    return sign + ((down + (down % 2)) / 10).toFixed(1);
  }
  return sign + size.toFixed(1);
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort((a, b) => {
      const left = people.get(a)!.hours;
      const right = people.get(b)!.hours;
      if (left > right) return -1;
      if (left < right) return 1;
      return compare(lowerCase(a), lowerCase(b));
    });
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      // Summed in printed order: floating-point addition order can change the last digit.
      total += hours;
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(compare).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Like the Python version: fail on invalid UTF-8 and keep a BOM as data.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
