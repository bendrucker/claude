import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// This began as a Python script, and finance relies on its output, so text, numbers and dates are read
// the way Python reads them wherever JavaScript's built-ins disagree.

const LINE_BREAK = new RegExp("\\r\\n|[\\n-\\r\\x1c-\\x1e\\x85\\u2028\\u2029]");

// Unlike trim(), strips \x1c-\x1f and \x85 and keeps a byte-order mark.
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const OUTER_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");

function strip(text: string): string {
  return text.replace(OUTER_SPACE, "");
}

const DIGITS = "\\d+(?:_\\d+)*";
const DECIMAL = new RegExp(`^[+-]?(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?$`, "i");
const NON_FINITE = /^([+-]?)(?:(inf(?:inity)?)|nan)$/i;

/** Maps any Unicode decimal digit, such as a full-width 7, to ASCII. Each script's digits are a run of ten. */
function asciiDigit(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

/** Returns undefined for text that is not a number. NaN is a value the text can spell out. */
function parseHours(text: string): number | undefined {
  const ascii = text.replace(/\p{Nd}/gu, asciiDigit);
  if (DECIMAL.test(ascii)) return Number(ascii.replaceAll("_", ""));
  const special = NON_FINITE.exec(ascii);
  if (!special) return undefined;
  if (!special[2]) return NaN;
  return special[1] === "-" ? -Infinity : Infinity;
}

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC would read years 0-99 as 1900-1999.
  return date;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** Monday is 1 and Sunday is 7. */
function isoWeekday(date: Date): number {
  return date.getUTCDay() || 7;
}

/** ISO 8601 week number: weeks start on Monday and belong to the year that holds their Thursday. */
function weekOf(day: Date): number {
  const thursday = addDays(day, 4 - isoWeekday(day));
  const newYear = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - newYear.getTime()) / DAY_MS / 7) + 1;
}

/** Reads YYYY-MM-DD, YYYYMMDD, and the ISO week forms YYYY-Www[-D] and YYYYWww[D]. */
function parseDay(text: string): Date | undefined {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const [year, month, day] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const date = utcDate(year, month, day);
    // An impossible date such as February 30 rolls over into another month.
    const exists = date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
    return year >= 1 && exists ? date : undefined;
  }
  const weekly = /^(\d{4})(-?)W(\d\d)(?:\2([1-7]))?$/.exec(text);
  if (weekly) {
    const [year, week, weekday] = [weekly[1], weekly[3], weekly[4] ?? 1].map(Number);
    const january4 = utcDate(year, 1, 4); // Always in week 1.
    const monday = addDays(january4, 1 - isoWeekday(january4) + (week - 1) * 7);
    const date = addDays(monday, weekday - 1);
    return year >= 1 && weekOf(monday) === week && date.getUTCFullYear() <= 9999 ? date : undefined;
  }
  return undefined;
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
    if (day === undefined || hours === undefined) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

// Each triple is upper, title and lower case.
const DIGRAPHS = "ǄǅǆǇǈǉǊǋǌǱǲǳ";

function titleChar(char: string): string {
  const digraph = DIGRAPHS.indexOf(char);
  if (digraph >= 0) return DIGRAPHS[digraph - (digraph % 3) + 1];
  if (/[ა-ჿ]/.test(char)) return char; // Georgian has capitals but does not use them in titles.
  // One letter can become several: ß is SS in upper case and Ss in title case.
  return char.toUpperCase().replace(/(?<=\p{Lu})\p{Lu}+/u, (rest) => rest.toLowerCase());
}

/** Capitalizes each letter that does not follow another, so "o'brien data-eng" becomes "O'Brien Data-Eng". */
function titleCase(text: string): string {
  return text.replace(/(\p{Cased})\p{Cased}*/gu, (word, first) => {
    // Lowercase the whole word, because a final sigma depends on the letters before it.
    return titleChar(first) + word.toLowerCase().slice(first.toLowerCase().length);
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

/** Orders by code point. The default order compares UTF-16 units, which puts emoji before full-width letters. */
function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  const length = Math.min(left.length, right.length);
  for (let i = 0; i < length; i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

/** One decimal place, with an exact tie going to the even digit: 0.25 is 0.2 and 0.75 is 0.8. */
function formatHours(hours: number): string {
  if (Number.isNaN(hours)) return "nan";
  if (!Number.isFinite(hours)) return hours > 0 ? "inf" : "-inf";
  if (Math.abs(hours) >= 1e21) return `${BigInt(hours)}.0`; // toFixed switches to an exponent here.
  // Only .25 and .75 are exact ties in binary, and toFixed already rounds .75 to the even digit.
  if (Math.abs(hours % 1) === 0.25) return `${hours < 0 ? "-" : ""}${Math.trunc(Math.abs(hours))}.2`;
  return hours.toFixed(1);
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
      total += hours; // In printed order, since the order of a floating-point sum can change its last digit.
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      const sorted = [...projects].sort(compareText).join(", ");
      out.push(`  ${name}${padding} ${formatHours(hours).padStart(5)}  ${sorted}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on malformed UTF-8 rather than mail out replacement characters.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
