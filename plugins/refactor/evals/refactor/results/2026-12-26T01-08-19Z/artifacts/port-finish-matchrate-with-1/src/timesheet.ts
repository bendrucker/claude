import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// Line breaks and whitespace as Python's str.splitlines() and str.strip() define them.
// Unlike trim(), strip() keeps U+FEFF and removes U+001C-U+001F and U+0085.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u{2028}\u{2029}]/u;
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const OUTER_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");

function strip(text: string): string {
  return text.replace(OUTER_SPACE, "");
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
    if (day === null || hours === null) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

function utcDay(year: number, month: number, dayOfMonth: number): Date {
  // Date.UTC() maps years 0-99 to 1900-1999; setUTCFullYear() does not.
  const day = new Date(0);
  day.setUTCFullYear(year, month - 1, dayOfMonth);
  return day;
}

/** Accepts what date.fromisoformat() does: calendar and ISO week dates, with or without dashes. */
function parseDay(text: string): Date | null {
  const calendar = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text) ?? /^(\d{4})(\d\d)(\d\d)$/.exec(text);
  if (calendar) {
    const [year, month, dayOfMonth] = calendar.slice(1).map(Number);
    const day = utcDay(year, month, dayOfMonth);
    const exists = day.getUTCMonth() === month - 1 && day.getUTCDate() === dayOfMonth;
    return year >= 1 && exists ? day : null;
  }
  const weekDate = /^(\d{4})-W(\d\d)(?:-([1-7]))?$/.exec(text) ?? /^(\d{4})W(\d\d)([1-7])?$/.exec(text);
  if (weekDate) {
    const [year, week, weekday] = [Number(weekDate[1]), Number(weekDate[2]), Number(weekDate[3] ?? 1)];
    const january4 = utcDay(year, 1, 4); // always in week 1
    const day = utcDay(year, 1, 4 - isoWeekday(january4) + (week - 1) * 7 + weekday);
    const exists = weekOf(day) === week;
    return year >= 1 && day.getUTCFullYear() <= 9999 && exists ? day : null;
  }
  return null;
}

/** Accepts what float() does: any decimal digits, underscores between digits, inf and nan, but no hex or "". */
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, decimalDigit);
  const special = /^([+-]?)(?:(inf|infinity)|nan)$/i.exec(ascii);
  if (special) return special[2] ? Number(`${special[1]}Infinity`) : NaN;
  const digits = "\\d+(?:_\\d+)*";
  const float = new RegExp(`^[+-]?(?:${digits}\\.?(?:${digits})?|\\.${digits})(?:e[+-]?${digits})?$`, "i");
  return float.test(ascii) ? Number(ascii.replaceAll("_", "")) : null;
}

/** Unicode assigns decimal digits in consecutive runs of ten, so the offset into the run gives the value. */
function decimalDigit(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

/** 1 for Monday to 7 for Sunday. */
function isoWeekday(day: Date): number {
  return day.getUTCDay() || 7;
}

/** ISO 8601 week number: a week belongs to the year that holds its Thursday. */
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (4 - isoWeekday(day)) * DAY_MS);
  const january1 = utcDay(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - january1.getTime()) / DAY_MS / 7) + 1;
}

/** str.title(): a letter is capitalized unless it follows another letter, so "o'brien" gives "O'Brien". */
function titleCase(text: string): string {
  // Lowercase the whole string, since a final sigma depends on its neighbors. "İ" is the only
  // character whose lowercase is longer than one code point, so stand in "I" to keep indexes aligned.
  const lowered = [...text.replaceAll("İ", "I").toLowerCase()];
  let afterLetter = false;
  return [...text]
    .map((char, i) => {
      const cased = !afterLetter ? titleChar(char) : char === "İ" ? "i\u{307}" : lowered[i];
      afterLetter = /\p{Cased}/u.test(char);
      return cased;
    })
    .join("");
}

/** Unicode titlecase of one character, which JavaScript lacks. It differs from uppercase only as below. */
function titleChar(char: string): string {
  if (/[\u{10d0}-\u{10ff}]/u.test(char)) return char; // Georgian has no titlecase
  if (/[\u{1c4}-\u{1c6}]/u.test(char)) return "\u{1c5}"; // the single character "Dž"
  if (/[\u{1c7}-\u{1c9}]/u.test(char)) return "\u{1c8}"; // the single character "Lj"
  if (/[\u{1ca}-\u{1cc}]/u.test(char)) return "\u{1cb}"; // the single character "Nj"
  if (/[\u{1f1}-\u{1f3}]/u.test(char)) return "\u{1f2}"; // the single character "Dz"
  const upper = char.toUpperCase();
  const [first, ...rest] = upper;
  if (rest.length === 0 || char === "\u{149}") return upper; // "ŉ" gives an apostrophe and "N"
  if (/[\u{1f80}-\u{1fff}]/u.test(char) && upper.endsWith("\u{399}")) {
    const title = `${upper.slice(0, -1)}\u{345}`; // Greek iota subscript stays a subscript
    return rest.length === 1 ? title.normalize("NFC") : title;
  }
  return first + rest.join("").toLowerCase(); // "ß" gives "Ss", "ﬁ" gives "Fi"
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

/** Orders by code point. The < operator orders by UTF-16 unit, which puts emoji before "Ａ". */
function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < left.length && i < right.length; i++) {
    if (left[i] !== right[i]) return left[i].codePointAt(0)! - right[i].codePointAt(0)!;
  }
  return left.length - right.length;
}

/** One decimal, with exact halves rounded to even like Python's ".1f". toFixed() rounds them up. */
function formatHours(hours: number): string {
  if (Number.isNaN(hours)) return "nan";
  const sign = hours < 0 ? "-" : "";
  const size = Math.abs(hours);
  if (size === Infinity) return `${sign}inf`;
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`; // toFixed() switches to exponents here
  // The only exact halves are .25 and .75, and rounding up is already right for .75.
  return sign + (size % 1 === 0.25 ? `${Math.trunc(size)}.2` : size.toFixed(1));
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = [...weeks.get(week)!].sort(([a, { hours: x }], [b, { hours: y }]) => {
      if (x === y) return compareText(a.toLowerCase(), b.toLowerCase());
      return x > y ? -1 : x < y ? 1 : 0; // 0 when either is NaN
    });
    for (const [name, { hours, projects }] of people) {
      total += hours; // in printed order, since float sums depend on it
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${name}${padding} ${formatHours(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 instead of mailing replacement characters, and keep a byte order mark as text.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
