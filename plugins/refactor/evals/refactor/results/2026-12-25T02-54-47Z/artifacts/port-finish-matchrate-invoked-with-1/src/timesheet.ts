import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// Not trim(): that also strips a byte order mark, and misses some control characters.
const EDGE_SPACE = /^[\t-\r\x1c-\x1f\x85\p{Z}]+|[\t-\r\x1c-\x1f\x85\p{Z}]+$/gu;
const LINE_BREAK = /\r\n|[\n-\r\x1c-\x1e\x85\p{Zl}\p{Zp}]/u;

function strip(text: string): string {
  return text.replace(EDGE_SPACE, "");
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

// The compact forms ignore two trailing UTF-8 bytes, as Python's date.fromisoformat does.
const CALENDAR_DAY = /^(\d{4})(?:-(\d\d)-(\d\d)|(\d\d)(\d\d)(?:[\0-\x7f]{2}|[\x80-\u{7ff}])?)$/u;
const WEEK_DAY = /^(\d{4})(?:-W(\d\d)(?:-(\d))?|W(\d\d)(?:(\d)(?:[\0-\x7f]{2}|[\x80-\u{7ff}])?)?)$/u;

/** Reads an ISO 8601 calendar date (2026-01-05, 20260105) or week date (2026-W02-1, 2026W02). */
function parseDay(text: string): Date | undefined {
  const calendar = CALENDAR_DAY.exec(text);
  if (calendar) {
    const year = Number(calendar[1]);
    const month = Number(calendar[2] ?? calendar[4]);
    const dayOfMonth = Number(calendar[3] ?? calendar[5]);
    const day = utcDay(year, month, dayOfMonth);
    const exists = day.getUTCMonth() === month - 1 && day.getUTCDate() === dayOfMonth;
    return year >= 1 && exists ? day : undefined;
  }
  const weekDate = WEEK_DAY.exec(text);
  if (weekDate) {
    const year = Number(weekDate[1]);
    const week = Number(weekDate[2] ?? weekDate[4]);
    const weekday = Number(weekDate[3] ?? weekDate[5] ?? 1);
    if (year < 1 || weekday < 1 || weekday > 7) return undefined;
    // January 4 is always in week 1.
    const firstWeek = utcDay(year, 1, 4);
    const day = addDays(firstWeek, (week - 1) * 7 + weekday - isoWeekday(firstWeek));
    return weekOf(day) === week && day.getUTCFullYear() <= 9999 ? day : undefined;
  }
  return undefined;
}

function utcDay(year: number, month: number, dayOfMonth: number): Date {
  const day = new Date(0);
  day.setUTCFullYear(year, month - 1, dayOfMonth); // Date.UTC would read years 0-99 as 1900-1999
  return day;
}

function addDays(day: Date, count: number): Date {
  return new Date(day.getTime() + count * DAY_MS);
}

function isoWeekday(day: Date): number {
  return day.getUTCDay() || 7;
}

/** ISO 8601 week number: weeks start on Monday and belong to the year of their Thursday. */
function weekOf(day: Date): number {
  const thursday = addDays(day, 4 - isoWeekday(day));
  const start = utcDay(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / DAY_MS / 7) + 1;
}

const NUMBER = /^[+-]?(?:\d+(?:_\d+)*(?:\.(?:\d+(?:_\d+)*)?)?|\.\d+(?:_\d+)*)(?:e[+-]?\d+(?:_\d+)*)?$/i;
const NON_FINITE = /^([+-]?)(?:(inf|infinity)|nan)$/i;

/** Accepts what Python's float() accepts, including digits from any script, such as full-width. */
function parseHours(text: string): number | undefined {
  const ascii = text.replace(/\p{Nd}/gu, decimalDigit);
  if (NUMBER.test(ascii)) return Number(ascii.replaceAll("_", ""));
  const special = NON_FINITE.exec(ascii);
  if (!special) return undefined;
  if (!special[2]) return NaN;
  return special[1] === "-" ? -Infinity : Infinity;
}

// Unicode allocates decimal digits in contiguous runs of ten, starting at zero.
function decimalDigit(char: string): string {
  const code = char.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

/** Capitalizes every letter that does not follow another letter: "data-eng" gives "Data-Eng". */
function titleCase(text: string): string {
  // Lowercased as a whole because the form of a Greek sigma depends on its neighbors.
  const lower = text.toLowerCase();
  let offset = 0;
  let afterLetter = false;
  let out = "";
  for (const char of text) {
    const end = offset + char.toLowerCase().length;
    out += afterLetter ? lower.slice(offset, end) : titleChar(char);
    offset = end;
    afterLetter = /\p{Cased}/u.test(char);
  }
  return out;
}

// JS has no title-case mapping, which differs from upper case for a few characters.
function titleChar(char: string): string {
  if (/[\u{10d0}-\u{10ff}]/u.test(char)) return char; // Georgian letters stay as they are
  const upper = char.toUpperCase();
  // The digraphs DŽ, LJ, NJ and DZ are followed by their title-case forms.
  if (/[\u{1c4}\u{1c7}\u{1ca}\u{1f1}]/u.test(upper)) return String.fromCharCode(upper.charCodeAt(0) + 1);
  // Greek vowels with an iota subscript keep it as a combining mark.
  if (/^.\u{399}$/u.test(upper)) return `${upper.charAt(0)}\u{345}`.normalize("NFC");
  if (/^.\u{342}\u{399}$/u.test(upper)) return `${upper.slice(0, 2)}\u{345}`;
  // Ligatures and "ß" capitalize only their first letter.
  if (/^\p{Lu}{2,}$/u.test(upper)) return upper.charAt(0) + upper.slice(1).toLowerCase();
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

// UTF-8 bytes sort in code point order. JS string comparison does not once emoji are involved.
function compareText(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

/** Formats to one decimal, rounding an exact tie to the even digit where toFixed rounds it up. */
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  const sign = value < 0 ? "-" : "";
  const size = Math.abs(value);
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`; // toFixed switches to exponents here
  const whole = Math.floor(size);
  // Only .25 and .75 are exact ties in binary.
  if (size - whole === 0.25) return `${sign}${whole}.2`;
  if (size - whole === 0.75) return `${sign}${whole}.8`;
  return sign + size.toFixed(1);
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = [...weeks.get(week)!].sort(([nameA, a], [nameB, b]) =>
      a.hours === b.hours ? compareText(nameA.toLowerCase(), nameB.toLowerCase()) : b.hours - a.hours,
    );
    for (const [name, { hours, projects }] of people) {
      total += hours; // added in printed order, because float addition depends on the order
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      const projectList = [...projects].sort(compareText).join(", ");
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${projectList}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Invalid UTF-8 has to fail the job, not turn into replacement characters.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const { entries, skipped } = parse(decoder.decode(readFileSync(process.argv[2] ?? 0)));
  process.stdout.write(render(summarize(entries), skipped));
}
