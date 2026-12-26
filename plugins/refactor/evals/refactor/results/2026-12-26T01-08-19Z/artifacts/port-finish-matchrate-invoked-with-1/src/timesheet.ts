import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// Unlike `\s` and `trim()`, this includes the \x1c-\x1f and \x85 separators and
// excludes the byte order mark, so a BOM stays part of the first field.
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const EDGE_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");
const LINE_BREAK = new RegExp("\\r\\n|[\\n-\\r\\x1c-\\x1e\\x85\\u2028\\u2029]");

const DIGITS = "\\d(?:_?\\d)*";
const DECIMAL = new RegExp(`^[+-]?(?:${DIGITS}\\.?(?:${DIGITS})?|\\.${DIGITS})(?:e[+-]?${DIGITS})?$`, "i");

function strip(text: string): string {
  return text.replace(EDGE_SPACE, "");
}

/** Midnight UTC. `Date.UTC` would read years 0-99 as 1900-1999. */
function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** ISO weekday, Monday = 1 through Sunday = 7. */
function weekday(day: Date): number {
  return day.getUTCDay() || 7;
}

/** ISO 8601 week number: a week belongs to the year that holds its Thursday. */
function weekOf(day: Date): number {
  const thursday = addDays(day, 4 - weekday(day));
  const yearStart = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - yearStart.getTime()) / DAY_MS / 7) + 1;
}

/** Reads the ISO forms YYYY-MM-DD and YYYY-Www-D (dashes and weekday optional). */
function parseDate(text: string): Date | undefined {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const [year, month, dayOfMonth] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const day = utcDate(year, month, dayOfMonth);
    const exists = day.getUTCMonth() === month - 1 && day.getUTCDate() === dayOfMonth;
    return year >= 1 && exists ? day : undefined;
  }
  const weekly = /^(\d{4})(-?)W(\d\d)(?:\2([1-7]))?$/.exec(text);
  if (weekly) {
    const [year, week, dayOfWeek] = [weekly[1], weekly[3], weekly[4] ?? 1].map(Number);
    const january4 = utcDate(year, 1, 4);
    const monday = addDays(january4, 1 - weekday(january4) + (week - 1) * 7);
    const day = addDays(monday, dayOfWeek - 1);
    return year >= 1 && weekOf(monday) === week && day.getUTCFullYear() <= 9999 ? day : undefined;
  }
  return undefined;
}

/** Unicode decimal digits come in runs of ten, so the offset into the run gives the value. */
function asciiDigit(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

/** Rejects what `Number` lets through, such as blanks and 0x literals. */
function parseHours(text: string): number | undefined {
  const ascii = text.replace(/\p{Nd}/gu, asciiDigit);
  if (DECIMAL.test(ascii)) return Number(ascii.replaceAll("_", ""));
  if (/^[+-]?inf(inity)?$/i.test(ascii)) return ascii.startsWith("-") ? -Infinity : Infinity;
  if (/^[+-]?nan$/i.test(ascii)) return NaN;
  return undefined;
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
    const day = parseDate(dayText);
    const hours = parseHours(hoursText);
    if (day === undefined || hours === undefined) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

/** Capitalizes after every uncased character, so "data-eng" becomes "Data-Eng". */
function titleCase(text: string): string {
  let out = "";
  let index = 0;
  let afterCased = false;
  for (const char of text) {
    if (afterCased) {
      // Lowercase sigma in context: its word-final form differs.
      out += char === "Σ" ? text.toLowerCase().charAt(text.slice(0, index).toLowerCase().length) : char.toLowerCase();
    } else if (/[ა-ჿ]/.test(char)) {
      out += char; // Georgian has uppercase but no title case.
    } else {
      const [first, ...rest] = char.toUpperCase();
      out += first + rest.join("").toLowerCase();
    }
    afterCased = /\p{Cased}/u.test(char);
    index += char.length;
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

/** Orders by code point, independent of locale and of UTF-16 surrogates. */
function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < left.length && i < right.length; i++) {
    if (left[i] !== right[i]) return left[i].codePointAt(0)! - right[i].codePointAt(0)!;
  }
  return left.length - right.length;
}

/** One decimal, with exact ties rounded to the even digit. */
function formatHours(hours: number): string {
  if (Number.isNaN(hours)) return "nan";
  if (!Number.isFinite(hours)) return hours < 0 ? "-inf" : "inf";
  const sign = hours < 0 ? "-" : "";
  const size = Math.abs(hours);
  // `toFixed` switches to exponent notation here; doubles this large are whole.
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`;
  // The only binary fractions halfway between tenths are .25 and .75. `toFixed`
  // rounds both up, which is already even for .75.
  if (size % 1 === 0.25) return `${sign}${Math.trunc(size)}.2`;
  return hours.toFixed(1);
}

/** Pads by code point; `padEnd` counts an emoji as two. */
function padName(name: string): string {
  return name + " ".repeat(Math.max(0, 12 - [...name].length));
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = [...weeks.get(week)!].sort(
      ([a, slotA], [b, slotB]) => slotB.hours - slotA.hours || compareText(a.toLowerCase(), b.toLowerCase()),
    );
    for (const [name, { hours, projects }] of people) {
      total += hours;
      const projectList = [...projects].sort(compareText).join(", ");
      out.push(`  ${padName(name)} ${formatHours(hours).padStart(5)}  ${projectList}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on malformed UTF-8 instead of reporting replacement characters.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
