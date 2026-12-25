import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// The output must match legacy/timesheet.py byte for byte, so the helpers below
// reproduce Python's rules where JavaScript's built-ins differ.

// Universal newlines plus str.splitlines().
// \p{Zl} and \p{Zp} are the line and paragraph separators.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\p{Zl}\p{Zp}]/u;

// str.strip() whitespace. Unlike trim(), it keeps a byte order mark (U+FEFF).
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const EDGE_SPACE = new RegExp(`^${SPACE}+|(?<!${SPACE})${SPACE}+$`, "g");
const strip = (text: string): string => text.replace(EDGE_SPACE, "");

function utcDate(year: number, month: number, day: number): Date {
  // Date.UTC() would read years 0-99 as 1900-1999.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

const addDays = (day: Date, days: number): Date => new Date(day.getTime() + days * 86_400_000);
const isoWeekday = (day: Date): number => day.getUTCDay() || 7;

// ISO 8601: a week belongs to the year that holds its Thursday.
function weekOf(day: Date): number {
  const thursday = addDays(day, 4 - isoWeekday(day));
  const start = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / 86_400_000 / 7) + 1;
}

// date.fromisoformat(): YYYY-MM-DD, YYYYMMDD, or an ISO week date.
function parseDate(text: string): Date | null {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  const weekly = /^(\d{4})(?:-W(\d\d)(?:-(\d))?|W(\d\d)(\d)?)$/.exec(text);
  const year = Number((calendar ?? weekly)?.[1]);
  if (!(year >= 1)) return null;
  if (calendar) {
    const month = Number(calendar[3]);
    const date = utcDate(year, month, Number(calendar[4]));
    // An out-of-range month or day rolls over into a different month.
    return month >= 1 && month <= 12 && date.getUTCMonth() === month - 1 ? date : null;
  }
  const week = Number(weekly![2] ?? weekly![4]);
  const weekday = Number(weekly![3] ?? weekly![5] ?? 1);
  if (week < 1 || weekday < 1 || weekday > 7) return null;
  const jan4 = utcDate(year, 1, 4);
  const date = addDays(jan4, (week - 1) * 7 + weekday - isoWeekday(jan4));
  // A week 53 that the year does not have lands in week 1 of the next year.
  return weekOf(date) === week && date.getUTCFullYear() <= 9999 ? date : null;
}

const DIGITS = "\\p{Nd}(?:_?\\p{Nd})*";
const FLOAT = new RegExp(
  `^[+-]?(?:(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?|inf(?:inity)?|nan)$`,
  "iu",
);

// Decimal digits come in contiguous runs of ten, starting at zero.
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

// float(): unlike Number(), it rejects "" and "0x10" and accepts "1_000", "inf" and "nan".
function parseHours(text: string): number | null {
  if (!FLOAT.test(text)) return null;
  const plain = text.replaceAll("_", "").replace(/\p{Nd}/gu, digitValue).toLowerCase();
  if (plain.endsWith("nan")) return NaN;
  if (/inf(inity)?$/.test(plain)) return plain.startsWith("-") ? -Infinity : Infinity;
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

// The titlecase form of one character, which JavaScript has no method for.
function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCharCode(0x1c5 + 3 * Math.floor((code - 0x1c4) / 3));
  if (code >= 0x1f1 && code <= 0x1f3) return "ǲ";
  if (code >= 0x10d0 && code <= 0x10ff) return char; // Georgian
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCharCode(code | 8);
  if ([0x1fb3, 0x1fc3, 0x1ff3].includes(code)) return String.fromCharCode(code + 9);
  if ([0x1fbc, 0x1fcc, 0x1ffc].includes(code)) return char;
  const upper = char.toUpperCase();
  // An iota subscript stays a subscript (U+0345) instead of becoming a capital iota.
  const subscript = String.fromCharCode(0x345);
  if (upper.length > 1 && char.normalize("NFD").includes(subscript)) return upper.slice(0, -1) + subscript;
  // "ß" uppercases to "SS" and titlecases to "Ss": only the first cased letter stays capital.
  const letters = [...upper];
  const head = letters.findIndex((letter) => /\p{Cased}/u.test(letter)) + 1;
  return letters.slice(0, head).join("") + letters.slice(head).join("").toLowerCase();
}

// str.title(): a word starts after any uncased character, so "web-app" becomes "Web-App".
function titleCase(text: string): string {
  // Lowercasing the whole string first keeps context rules such as the Greek final sigma.
  const lower = [...text.toLowerCase()];
  let out = "";
  let inWord = false;
  let at = 0;
  for (const char of text) {
    const size = [...char.toLowerCase()].length;
    out += inWord ? lower.slice(at, at + size).join("") : titleChar(char);
    at += size;
    inWord = /\p{Cased}/u.test(char);
  }
  return out;
}

export function summarize(entries: Entry[]): Weeks {
  const weeks: Weeks = new Map();
  for (const { day, person, hours, project } of entries) {
    // Keyed by week number alone, so the same week of two years is merged.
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

// Python orders strings by code point, not by locale or UTF-16 code unit.
function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < left.length && i < right.length; i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

// Python's ".1f" rounds an exact tie to even, where toFixed() rounds it away from zero.
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  const sign = value < 0 || Object.is(value, -0) ? "-" : "";
  const size = Math.abs(value);
  if (size === Infinity) return `${sign}inf`;
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`;
  // x.25 is the only tie where toFixed() picks the odd digit.
  return sign + (size % 1 === 0.25 ? `${Math.floor(size)}.2` : size.toFixed(1));
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    // Most hours first, then by name. As in Python, NaN ties with every number.
    const names = [...people.keys()].sort((a, b) => {
      const left = people.get(a)!.hours;
      const right = people.get(b)!.hours;
      if (left === right) return compareText(a.toLowerCase(), b.toLowerCase());
      return left > right ? -1 : left < right ? 1 : 0;
    });
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      // Added in printed order: floating-point sums depend on it.
      total += hours;
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 and keep a byte order mark, as Python's "utf-8" codec does.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
