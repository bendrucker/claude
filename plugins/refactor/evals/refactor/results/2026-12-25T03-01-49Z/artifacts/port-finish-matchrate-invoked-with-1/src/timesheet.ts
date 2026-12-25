import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// This must produce the same report as legacy/timesheet.py, so text, dates and
// numbers follow Python's rules wherever JavaScript's built-ins differ.

// str.isspace(): unlike String.prototype.trim, includes U+001C-001F and U+0085 but not U+FEFF.
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const LEADING_SPACE = new RegExp(`^${SPACE}+`);
const TRAILING_SPACE = new RegExp(`(?<!${SPACE})${SPACE}+$`);
// str.splitlines()
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c-\\x1e\\x85\\u2028\\u2029]");

function strip(text: string): string {
  return text.replace(LEADING_SPACE, "").replace(TRAILING_SPACE, "");
}

// date.fromisoformat(): YYYY-MM-DD, YYYYMMDD, YYYY-Www[-D] and YYYYWww[D].
const ISO_DATE = /^(\d{4})(-?)(?:(\d\d)\2(\d\d)|W(\d\d)(?:\2([1-7]))?)$/;

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC would read years 0-99 as 1900-1999
  return date;
}

function parseDate(text: string): Date | null {
  const match = ISO_DATE.exec(text);
  if (!match) return null;
  const [, yearText, , monthText, dayText, weekText, weekdayText] = match;
  const year = Number(yearText);
  if (year === 0) return null;
  if (weekText === undefined) {
    const date = utcDate(year, Number(monthText), Number(dayText));
    const unchanged = date.getUTCMonth() === Number(monthText) - 1 && date.getUTCDate() === Number(dayText);
    return unchanged ? date : null;
  }
  const week = Number(weekText);
  // December 28 is always in the last ISO week of its year.
  if (week < 1 || week > weekOf(utcDate(year, 12, 28))) return null;
  // January 4 is always in week 1.
  const monday = 4 - ((utcDate(year, 1, 4).getUTCDay() || 7) - 1);
  const date = utcDate(year, 1, monday + (week - 1) * 7 + Number(weekdayText ?? 1) - 1);
  return date.getUTCFullYear() <= 9999 ? date : null;
}

// float(): any Unicode decimal digit, "_" between digits, inf and nan; no hex, no empty string.
const DIGITS = "\\d(?:_?\\d)*";
const FLOAT = new RegExp(
  `^[+-]?(?:(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?|inf(?:inity)?|nan)$`,
  "i",
);
const DECIMAL_DIGIT = /\p{Nd}/u;

// Each script's decimal digits are a contiguous run that starts at zero.
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let zero = code;
  while (DECIMAL_DIGIT.test(String.fromCodePoint(zero - 1))) zero--;
  return String((code - zero) % 10);
}

function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  if (!FLOAT.test(ascii)) return null;
  const unsigned = ascii.replace(/^[+-]/, "").replaceAll("_", "").toLowerCase();
  const magnitude = unsigned.startsWith("inf") ? Infinity : Number(unsigned);
  return ascii.startsWith("-") ? -magnitude : magnitude;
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

// ISO 8601 week number: a week belongs to the year that holds its Thursday.
function weekOf(day: Date): number {
  const thursday = new Date(day);
  thursday.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7));
  const start = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / (7 * 86_400_000)) + 1;
}

const CASED = /\p{Cased}/u;
const FINAL_SIGMA = /(?<=\p{Cased}\p{Case_Ignorable}*)\u{3a3}(?!\p{Case_Ignorable}*\p{Cased})/gu;
const IOTA_SUBSCRIPT = String.fromCodePoint(0x345);

// The titlecase form of one character, which differs from uppercase for a few.
function toTitle(char: string): string {
  const code = char.codePointAt(0)!;
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(0x1c5 + 3 * Math.floor((code - 0x1c4) / 3));
  if (code >= 0x1f1 && code <= 0x1f3) return String.fromCodePoint(0x1f2);
  if (code >= 0x10d0 && code <= 0x10ff) return char; // Georgian
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCodePoint(code | 8); // Greek with iota subscript
  if (code === 0x1fb3 || code === 0x1fbc) return String.fromCodePoint(0x1fbc);
  if (code === 0x1fc3 || code === 0x1fcc) return String.fromCodePoint(0x1fcc);
  if (code === 0x1ff3 || code === 0x1ffc) return String.fromCodePoint(0x1ffc);
  const upper = char.toUpperCase();
  if (upper.length === 1) return upper;
  // The other iota-subscript letters uppercase to a full iota but titlecase to the subscript.
  if (code >= 0x1f00 && code <= 0x1fff && upper.endsWith(String.fromCodePoint(0x399))) {
    return upper[0] + upper.slice(1, -1) + IOTA_SUBSCRIPT;
  }
  // Expansions such as sharp s -> "SS" keep only the first cased letter capital.
  const [head] = /^\P{Cased}*\p{Cased}/u.exec(upper) ?? [upper];
  return head + upper.slice(head.length).toLowerCase();
}

// str.title(): capitalize after every uncased character, not only after spaces.
function titleCase(text: string): string {
  let result = "";
  let afterCased = false;
  for (const char of text.replace(FINAL_SIGMA, String.fromCodePoint(0x3c2))) {
    result += afterCased ? char.toLowerCase() : toTitle(char);
    afterCased = CASED.test(char);
  }
  return result;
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

// Python orders strings by code point; JavaScript by UTF-16 unit, or by locale.
function byCodePoint(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < left.length && i < right.length; i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

// Python's ".1f": exact ties go to the even digit, where toFixed goes away from zero.
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.0`;
  const text = value.toFixed(1);
  const quarters = value * 4;
  const tie = Number.isInteger(quarters) && quarters % 2 !== 0;
  const last = Number(text.at(-1));
  return tie && last % 2 !== 0 ? `${text.slice(0, -1)}${last - 1}` : text;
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
      total += hours; // in printed order: floating-point addition depends on it
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(byCodePoint).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 and keep a leading BOM, as Python's "utf-8" codec does.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
