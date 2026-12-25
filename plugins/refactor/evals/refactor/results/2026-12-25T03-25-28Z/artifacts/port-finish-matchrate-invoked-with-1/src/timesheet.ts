import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// Exports contain form feeds, lone carriage returns, and Unicode line separators as line breaks.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\p{Zl}\p{Zp}]/u;

// Unlike String.trim, this strips \x1c-\x1f and \x85, and keeps a byte order mark.
const EDGE_SPACE = /^[\t-\r\x1c-\x1f\x85\p{Z}]+|[\t-\r\x1c-\x1f\x85\p{Z}]+$/gu;

const ISO_DATE = /^(\d{4})(-?)(?:(\d{2})\2(\d{2})|W(\d{2})(?:\2([1-7]))?)$/;
const DECIMAL = /^[+-]?(?:\d+(?:_\d+)*(?:\.(?:\d+(?:_\d+)*)?)?|\.\d+(?:_\d+)*)(?:e[+-]?\d+(?:_\d+)*)?$/i;
const NON_FINITE = /^([+-]?)(?:(inf(?:inity)?)|nan)$/i;

function strip(text: string): string {
  return text.replace(EDGE_SPACE, "");
}

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC would read years 0-99 as 19xx
  return date;
}

/** Parse an ISO 8601 calendar date or week date, with or without separators. */
function parseDay(text: string): Date | undefined {
  const match = ISO_DATE.exec(text);
  if (!match) return undefined;
  const year = Number(match[1]);
  if (year < 1) return undefined;
  if (match[3] !== undefined) {
    const month = Number(match[3]);
    const dayOfMonth = Number(match[4]);
    const date = utcDate(year, month, dayOfMonth);
    const exists = date.getUTCMonth() === month - 1 && date.getUTCDate() === dayOfMonth;
    return exists ? date : undefined;
  }
  const week = Number(match[5]);
  const jan4 = utcDate(year, 1, 4); // always in week 1
  const offset = (week - 1) * 7 + Number(match[6] ?? 1) - 1 - daysSinceMonday(jan4);
  const date = new Date(jan4.getTime() + offset * DAY_MS);
  return weekOf(date) === week && date.getUTCFullYear() <= 9999 ? date : undefined;
}

/** Convert any script's decimal digits, such as full-width ones, to ASCII. */
function asciiDigits(text: string): string {
  return text.replace(/\p{Nd}/gu, (digit) => {
    // Unicode encodes decimal digits as contiguous runs of 0-9.
    const code = digit.codePointAt(0)!;
    let before = 0;
    while (/\p{Nd}/u.test(String.fromCodePoint(code - before - 1))) before++;
    return String(before % 10);
  });
}

/** Unlike Number(), rejects blanks and hex, and accepts "1_000", "inf", and "nan". */
function parseHours(text: string): number | undefined {
  const ascii = asciiDigits(text);
  if (DECIMAL.test(ascii)) return Number(ascii.replaceAll("_", ""));
  const special = NON_FINITE.exec(ascii);
  if (!special) return undefined;
  if (!special[2]) return NaN;
  return special[1] === "-" ? -Infinity : Infinity;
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
    if (day === undefined || hours === undefined) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

function daysSinceMonday(day: Date): number {
  return (day.getUTCDay() + 6) % 7;
}

/** ISO 8601 week number: weeks start on Monday and belong to the year holding their Thursday. */
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (3 - daysSinceMonday(day)) * DAY_MS);
  const yearStart = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - yearStart.getTime()) / DAY_MS / 7) + 1;
}

// Upper-case forms whose title case is a different character, or keeps both letters upper.
const TITLE_BY_UPPER: Record<string, string> = { "Ǆ": "ǅ", "Ǉ": "ǈ", "Ǌ": "ǋ", "Ǳ": "ǲ", "ʼN": "ʼN" };

/** Unicode title case of one character, which JavaScript only offers as upper case. */
function titleChar(char: string): string {
  if (/[\u{10d0}-\u{10ff}]/u.test(char)) return char; // Georgian has no title case
  const upper = char.toUpperCase();
  if (TITLE_BY_UPPER[upper]) return TITLE_BY_UPPER[upper];
  if (/[\u{1f80}-\u{1fff}]/u.test(char) && /.\u{399}$/u.test(upper)) {
    // A Greek iota subscript stays one, composed only when no accent sits between it and the letter.
    const title = `${upper.slice(0, -1)}\u{345}`;
    return title.length === 2 ? title.normalize("NFC") : title;
  }
  const [first = "", ...rest] = upper;
  return first + rest.join("").toLowerCase();
}

/** Capitalize every letter that does not follow a letter, so "data-eng" becomes "Data-Eng". */
function titleCase(text: string): string {
  const lower = text.toLowerCase(); // lowercased whole, because a final sigma depends on its context
  let out = "";
  let at = 0;
  let afterLetter = false;
  for (const char of text) {
    const end = at + char.toLowerCase().length;
    out += afterLetter ? lower.slice(at, end) : titleChar(char);
    at = end;
    afterLetter = /\p{Cased}/u.test(char);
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

/** Order by code point. The default sort compares UTF-16 units, which misplaces emoji. */
function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < left.length && i < right.length; i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

/** One decimal, with exact ties going to the even digit: 0.25 is "0.2", where toFixed gives "0.3". */
function formatHours(hours: number): string {
  if (Number.isNaN(hours)) return "nan";
  const sign = hours < 0 ? "-" : "";
  const size = Math.abs(hours);
  if (size === Infinity) return `${sign}inf`;
  if (size % 1 === 0.25) return `${sign}${Math.trunc(size)}.2`;
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`; // toFixed switches to exponents here
  return sign + size.toFixed(1);
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = [...weeks.get(week)!].sort(([a, { hours: aHours }], [b, { hours: bHours }]) => {
      if (aHours === bHours) return compareText(a.toLowerCase(), b.toLowerCase());
      return aHours > bHours ? -1 : aHours < bHours ? 1 : 0;
    });
    for (const [name, { hours, projects }] of people) {
      total += hours; // in printed order, because float addition is order-sensitive
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      const list = [...projects].sort(compareText).join(", ");
      out.push(`  ${name}${padding} ${formatHours(hours).padStart(5)}  ${list}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on malformed UTF-8 instead of mailing replacement characters.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
