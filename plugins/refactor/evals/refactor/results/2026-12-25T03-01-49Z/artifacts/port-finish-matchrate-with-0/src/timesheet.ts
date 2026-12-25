import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// The export format is defined by what Python's str methods accept, which differs
// from the JavaScript built-ins: str.splitlines() and str.strip() here.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u{2028}\u{2029}]/u;
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const OUTER_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");

const strip = (text: string): string => text.replace(OUTER_SPACE, "");

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // unlike Date.UTC, keeps years below 100
  return date;
}

function isoWeek(day: Date): number {
  const thursday = new Date(day.getTime() + (3 - ((day.getUTCDay() + 6) % 7)) * DAY_MS);
  const start = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / (7 * DAY_MS)) + 1;
}

/** Python's date.fromisoformat: calendar or ISO week dates, with or without dashes. */
function parseDate(text: string): Date | null {
  const calendar = /^([0-9]{4})(-?)([0-9]{2})\2([0-9]{2})$/.exec(text);
  if (calendar) {
    const [year, month, day] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const date = utcDate(year, month, day);
    // An impossible day such as 02-30 rolls over into another month.
    return year >= 1 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
  }
  const weekly = /^([0-9]{4})(-?)W([0-9]{2})(?:\2([0-9]))?$/.exec(text);
  if (!weekly) return null;
  const [year, week, weekday] = [weekly[1], weekly[3], weekly[4] ?? "1"].map(Number);
  if (year < 1 || week < 1 || week > isoWeek(utcDate(year, 12, 28)) || weekday < 1 || weekday > 7) return null;
  const jan4 = utcDate(year, 1, 4);
  const offset = (week - 1) * 7 + weekday - 1 - ((jan4.getUTCDay() + 6) % 7);
  const date = new Date(jan4.getTime() + offset * DAY_MS);
  return date.getUTCFullYear() <= 9999 ? date : null;
}

const DIGITS = "\\p{Nd}(?:_?\\p{Nd})*";
const FLOAT = new RegExp(
  `^[+-]?(?:inf(?:inity)?|nan|(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?)$`,
  "iu",
);

// Decimal digits come in contiguous runs of ten that start at zero.
function asciiDigit(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

/** Python's float(): null where it would raise ValueError. */
function parseHours(text: string): number | null {
  if (!FLOAT.test(text)) return null;
  const plain = text.replaceAll("_", "").replace(/\p{Nd}/gu, asciiDigit).toLowerCase();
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

/** Python's str.title(): a letter is capitalized when no cased character precedes it. */
function titleCase(text: string): string {
  let out = "";
  let afterCased = false;
  let index = 0;
  for (const char of text) {
    index += char.length;
    if (afterCased) {
      // A capital sigma that ends a word takes the final form.
      const final = char === "Σ" && !/^\p{Case_Ignorable}*\p{Cased}/u.test(text.slice(index));
      out += final ? "ς" : char.toLowerCase();
    } else {
      out += titleChar(char);
    }
    afterCased = /\p{Cased}/u.test(char);
  }
  return out;
}

// Titlecase differs from uppercase for digraphs, Georgian, ligatures, and Greek iota forms.
function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  if (/[Ǆ-ǌǱ-ǳ]/.test(char)) {
    const first = code >= 0x01f1 ? 0x01f1 : 0x01c4 + Math.floor((code - 0x01c4) / 3) * 3;
    return String.fromCharCode(first + 1);
  }
  if (/[ა-ჿ]/.test(char)) return char;
  // These uppercase to two letters but have a single titlecase form.
  if (/[ᾀ-ᾯᾳᾼῃῌῳῼ]/.test(char)) {
    return String.fromCharCode(code <= 0x1faf ? code | 8 : (code & ~0xf) | 0xc);
  }
  const upper = char.toUpperCase();
  const [head, ...tail] = upper;
  if (tail.length === 0) return head;
  // A trailing capital iota stands for the subscript, which titlecase keeps as a mark.
  if (tail.at(-1) === "Ι") return upper.slice(0, -1) + "\u{345}";
  // An uncased first part (the apostrophe in ŉ) leaves the next letter capitalized.
  return /\p{Cased}/u.test(head) ? head + tail.join("").toLowerCase() : upper;
}

export function summarize(entries: Entry[]): Weeks {
  const weeks: Weeks = new Map();
  for (const { day, person, hours, project } of entries) {
    const week = isoWeek(day);
    if (!weeks.has(week)) weeks.set(week, new Map());
    const people = weeks.get(week)!;
    if (!people.has(person)) people.set(person, { hours: 0, projects: new Set() });
    const slot = people.get(person)!;
    slot.hours += hours;
    slot.projects.add(titleCase(project));
  }
  return weeks;
}

/** Code point order, as Python compares strings. Neither < nor localeCompare does this. */
function compareText(a: string, b: string): number {
  const left = Array.from(a, (c) => c.codePointAt(0)!);
  const right = Array.from(b, (c) => c.codePointAt(0)!);
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return left.length - right.length;
}

/** Python's format(value, ".1f"), which rounds exact ties to even; toFixed rounds them up. */
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  const sign = value < 0 || Object.is(value, -0) ? "-" : "";
  const size = Math.abs(value);
  if (size === Infinity) return `${sign}inf`;
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`;
  // Only an odd number of quarters lies exactly halfway between two tenths.
  if (Number.isInteger(size * 4) && !Number.isInteger(size * 2)) {
    const below = Math.floor(size * 10);
    return sign + ((below + (below % 2)) / 10).toFixed(1);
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
      const [left, right] = [people.get(a)!.hours, people.get(b)!.hours];
      if (left !== right && !Number.isNaN(left - right)) return right - left;
      return compareText(a.toLowerCase(), b.toLowerCase());
    });
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      // Added in printed order: float addition order can change the last digit.
      total += hours;
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Like Python, fail on invalid UTF-8 and keep a byte order mark.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
