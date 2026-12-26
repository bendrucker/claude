import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

const LINE_BREAK = /[\n-\r\x1c-\x1e\x85\u{2028}\u{2029}]/u;
// Unlike String#trim, this keeps a byte order mark, so a first line that starts
// with one is counted as skipped.
const OUTER_SPACE = /^(?:(?!\u{feff})[\s\x1c-\x1f\x85])+|(?:(?!\u{feff})[\s\x1c-\x1f\x85])+$/gu;

function strip(text: string): string {
  return text.replace(OUTER_SPACE, "");
}

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of text.split(LINE_BREAK)) {
    const content = strip(line);
    if (content === "" || content.startsWith("#")) continue;
    const fields = content.split(",").map(strip);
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

/** Date.UTC maps years 0-99 to 1900-1999; this does not. */
function utcDay(year: number, month: number, dayOfMonth: number): Date {
  const day = new Date(0);
  day.setUTCFullYear(year, month - 1, dayOfMonth);
  return day;
}

/** Reads an ISO 8601 calendar date or week date, or returns null if no such day exists. */
function parseDay(text: string): Date | null {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const [year, month, dayOfMonth] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const day = utcDay(year, month, dayOfMonth);
    const exists = day.getUTCMonth() === month - 1 && day.getUTCDate() === dayOfMonth;
    return year >= 1 && exists ? day : null;
  }
  const weekDate = /^(\d{4})(-?)W(\d\d)(?:\2([1-7]))?$/.exec(text);
  if (weekDate) {
    const [year, week, weekday] = [weekDate[1], weekDate[3], weekDate[4] ?? "1"].map(Number);
    const day = utcDay(year, 1, 4);
    day.setUTCDate(4 - isoWeekday(day) + (week - 1) * 7 + weekday);
    return year >= 1 && day.getUTCFullYear() <= 9999 && weekOf(day) === week ? day : null;
  }
  return null;
}

/** Reads a decimal number in any script's digits, or returns null. */
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  if (/^[+-]?(?:\d(?:_?\d)*\.?(?:\d(?:_?\d)*)?|\.\d(?:_?\d)*)(?:e[+-]?\d(?:_?\d)*)?$/i.test(ascii)) {
    return Number(ascii.replaceAll("_", ""));
  }
  if (/^[+-]?nan$/i.test(ascii)) return NaN;
  if (/^[+-]?inf(?:inity)?$/i.test(ascii)) return ascii.startsWith("-") ? -Infinity : Infinity;
  return null;
}

/** Unicode lays out each script's decimal digits as a contiguous run from 0 to 9. */
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let first = code;
  while (/^\p{Nd}$/u.test(String.fromCodePoint(first - 1))) first--;
  return String((code - first) % 10);
}

function isoWeekday(day: Date): number {
  return day.getUTCDay() || 7;
}

/** ISO 8601 week number: weeks start on Monday and belong to the year of their Thursday. */
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (4 - isoWeekday(day)) * DAY_MS);
  const yearStart = utcDay(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - yearStart.getTime()) / DAY_MS / 7) + 1;
}

// A capital sigma that ends a word, looking past marks and apostrophes on either side.
const FINAL_SIGMA =
  /(?<=(?!\p{Case_Ignorable})\p{Cased}\p{Case_Ignorable}*)\u{3a3}(?!\p{Case_Ignorable}*(?!\p{Case_Ignorable})\p{Cased})/gu;

/** Capitalizes every run of letters, so "o'brien data-eng" becomes "O'Brien Data-Eng". */
function titleCase(text: string): string {
  return text
    .replace(FINAL_SIGMA, "\u{3c2}")
    .replace(/(\p{Cased})(\p{Cased}*)/gu, (_, first: string, rest: string) => {
      return titleLetter(first) + Array.from(rest, (letter) => letter.toLowerCase()).join("");
    });
}

/** Unicode titlecase, which differs from uppercase for the letters handled here. */
function titleLetter(letter: string): string {
  if (/[\u{10d0}-\u{10ff}]/u.test(letter)) return letter; // Georgian
  if (/[\u{1c4}-\u{1c6}]/u.test(letter)) return "\u{1c5}"; // two letters in one character
  if (/[\u{1c7}-\u{1c9}]/u.test(letter)) return "\u{1c8}";
  if (/[\u{1ca}-\u{1cc}]/u.test(letter)) return "\u{1cb}";
  if (/[\u{1f1}-\u{1f3}]/u.test(letter)) return "\u{1f2}";
  const upper = letter.toUpperCase();
  // Sharp s and the Latin and Armenian ligatures expand to two or three letters.
  if (/[\u{df}\u{587}\u{fb00}-\u{fb17}]/u.test(letter)) return upper[0] + upper.slice(1).toLowerCase();
  // Greek iota subscript stays a subscript instead of becoming a capital iota.
  if (/.\u{345}$/u.test(letter.normalize("NFD"))) {
    const title = `${upper.slice(0, -1)}\u{345}`;
    return title.length === 2 ? title.normalize("NFC") : title;
  }
  return upper;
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

/** Orders by code point: UTF-8 bytes sort that way, while UTF-16 units do not. */
function compareText(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

function padEnd(text: string, codePoints: number): string {
  return text + " ".repeat(Math.max(0, codePoints - [...text].length));
}

/** Formats to one decimal, rounding exact ties to even, where toFixed rounds them up. */
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value < 0 ? "-inf" : "inf";
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.0`; // toFixed switches to an exponent
  // The only ties a double can hold end in .25 or .75, and toFixed already rounds .75 to even.
  if (Math.abs(value % 1) === 0.25) return value.toFixed(2).slice(0, -1);
  return value.toFixed(1);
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
      total += hours;
      const projectList = [...projects].sort(compareText).join(", ");
      out.push(`  ${padEnd(name, 12)} ${oneDecimal(hours).padStart(5)}  ${projectList}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 instead of mailing a report with replacement characters.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
