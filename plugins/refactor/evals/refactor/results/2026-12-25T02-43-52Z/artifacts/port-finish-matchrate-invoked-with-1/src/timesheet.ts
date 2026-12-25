import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// The helpers below reproduce Python built-ins, so that output matches the
// summary this replaced. The JavaScript built-ins differ from them.

// str.splitlines() boundaries
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u{2028}\u{2029}]/u;

// str.strip() whitespace. Unlike trim(), it keeps a byte order mark.
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const EDGE_SPACE = new RegExp(`^${SPACE}+|(?<!${SPACE})${SPACE}+$`, "g");
const strip = (text: string): string => text.replace(EDGE_SPACE, "");

const DAY_MS = 86_400_000;

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC() reads years 0-99 as 19xx
  return date;
}

const isoWeekday = (day: Date): number => day.getUTCDay() || 7;

function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (4 - isoWeekday(day)) * DAY_MS);
  const start = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / (7 * DAY_MS)) + 1;
}

// date.fromisoformat(): YYYY-MM-DD, YYYYMMDD, YYYY-Www[-D], YYYYWww[D]
function parseDate(text: string): Date | null {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const [year, month, day] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const date = utcDate(year, month, day);
    // an out-of-range month or day rolls over into another month
    return year >= 1 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
  }
  const weekDate = /^(\d{4})(-?)W(\d\d)(?:\2(\d))?$/.exec(text);
  if (!weekDate) return null;
  const year = Number(weekDate[1]);
  const week = Number(weekDate[3]);
  const weekday = Number(weekDate[4] ?? 1);
  if (year < 1 || week < 1 || weekday < 1 || weekday > 7) return null;
  const jan4 = utcDate(year, 1, 4); // always in week 1
  const date = new Date(jan4.getTime() + ((week - 1) * 7 + weekday - isoWeekday(jan4)) * DAY_MS);
  // week 53 exists only in some years
  return weekOf(date) === week && date.getUTCFullYear() <= 9999 ? date : null;
}

const DIGITS = "\\d(?:_?\\d)*";
const FLOAT = new RegExp(
  `^[+-]?(?:inf(?:inity)?|nan|(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?)$`,
  "i",
);

// float() accepts decimal digits from any script
function asciiDigit(digit: string): string {
  const code = digit.codePointAt(0)!;
  let zero = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
  return String((code - zero) % 10);
}

function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, asciiDigit);
  if (!FLOAT.test(ascii)) return null;
  const plain = ascii.replaceAll("_", "").toLowerCase();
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

// The title-case form of one character, which is not always its upper case
function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  if (code >= 0x10d0 && code <= 0x10ff) return char; // Georgian has no title case
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(0x1c5 + 3 * Math.floor((code - 0x1c4) / 3));
  if (code >= 0x1f1 && code <= 0x1f3) return "\u{1f2}";
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCodePoint(code | 8);
  if ([0x1fb3, 0x1fc3, 0x1ff3].includes(code)) return String.fromCodePoint(code + 9);
  if ([0x1fbc, 0x1fcc, 0x1ffc].includes(code)) return char;
  const upper = char.toUpperCase();
  if (code === 0x149) return upper;
  // "ß" gives "Ss", and a trailing Greek iota stays a subscript
  return upper.charAt(0) + upper.slice(1).replace(/\u{399}$/u, "\u{345}").toLowerCase();
}

// str.title(): every run of cased characters is capitalized, so "data-eng" is "Data-Eng"
function titleCase(text: string): string {
  return text.replace(/\p{Cased}+/gu, (run) => {
    const first = String.fromCodePoint(run.codePointAt(0)!);
    // lowercase the whole run so that a final sigma is recognized
    return titleChar(first) + run.toLowerCase().slice(first.toLowerCase().length);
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

// Python orders strings by code point, not by locale or UTF-16 unit
function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

// format(value, ".1f"): exact ties round to even, where toFixed() rounds them up
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  if (Object.is(value, -0)) return "-0.0";
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.0`;
  // x.25 is the only tie that toFixed() gets wrong
  if (Math.abs(value % 1) === 0.25) return (value - Math.sign(value) * 0.05).toFixed(1);
  return value.toFixed(1);
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort(
      (a, b) => people.get(b)!.hours - people.get(a)!.hours || compareText(a.toLowerCase(), b.toLowerCase()),
    );
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // in printed order: float addition depends on it
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Invalid UTF-8 must fail the job rather than be mailed with replacement characters
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
