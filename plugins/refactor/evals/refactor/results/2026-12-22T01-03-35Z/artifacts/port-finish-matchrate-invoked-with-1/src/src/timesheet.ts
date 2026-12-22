import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// This file reproduces the output of the Python script it replaces, so several
// helpers follow Python's string, number and date rules rather than JavaScript's.

// str.splitlines() boundaries and str.strip() whitespace. Neither includes U+FEFF,
// so a line that starts with a byte order mark is not a comment or a valid date.
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c-\\x1e\\x85\\u2028\\u2029]");
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const EDGE_SPACE = new RegExp(`^${SPACE}+|(?<!${SPACE})${SPACE}+$`, "g");
const strip = (text: string): string => text.replace(EDGE_SPACE, "");

// date.fromisoformat(): YYYY-MM-DD, YYYYMMDD, YYYY-Www[-D] or YYYYWww[D].
function parseDay(text: string): Date | undefined {
  const calendar = /^([0-9]{4})(-?)([0-9]{2})\2([0-9]{2})$/.exec(text);
  if (calendar) {
    const [year, month, date] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const day = utcDay(year, month - 1, date);
    const valid = year >= 1 && day.getUTCMonth() === month - 1 && day.getUTCDate() === date;
    return valid ? day : undefined;
  }
  const week = /^([0-9]{4})(?:-W([0-9]{2})(?:-([0-9]))?|W([0-9]{2})([0-9])?)$/.exec(text);
  if (!week) return undefined;
  const year = Number(week[1]);
  const number = Number(week[2] ?? week[4]);
  const weekday = Number(week[3] ?? week[5] ?? 1);
  if (year < 1 || number < 1 || weekday < 1 || weekday > 7) return undefined;
  const jan4 = utcDay(year, 0, 4);
  const day = utcDay(year, 0, 4 - isoWeekday(jan4) + 1 + (number - 1) * 7 + weekday - 1);
  // Rejects week 53 of a 52-week year, and days past year 9999.
  return weekOf(day) === number && day.getUTCFullYear() <= 9999 ? day : undefined;
}

// Date.UTC() would read years 0-99 as 1900-1999.
function utcDay(year: number, month: number, date: number): Date {
  const day = new Date(0);
  day.setUTCFullYear(year, month, date);
  return day;
}

// Monday is 1, Sunday is 7.
function isoWeekday(day: Date): number {
  return day.getUTCDay() || 7;
}

// ISO 8601 week number: the week belongs to the year that holds its Thursday.
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (4 - isoWeekday(day)) * 86_400_000);
  const start = utcDay(thursday.getUTCFullYear(), 0, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / 86_400_000 / 7) + 1;
}

// float(): unlike Number(), rejects "" and "0x1A", and accepts "1_000", "inf" and "nan".
const DIGITS = "\\p{Nd}(?:_?\\p{Nd})*";
const FLOAT = new RegExp(`^[+-]?(?:(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?|inf(?:inity)?|nan)$`, "iu");

// Unicode decimal digits come in contiguous runs of 0-9.
function asciiDigit(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

function parseHours(text: string): number | undefined {
  if (!FLOAT.test(text)) return undefined;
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

// Unicode titlecase of one character, which JavaScript has no method for.
function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  // Latin digraphs have a titlecase form distinct from their uppercase form.
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(0x1c5 + 3 * Math.floor((code - 0x1c4) / 3));
  if (code >= 0x1f1 && code <= 0x1f3) return String.fromCodePoint(0x1f2);
  // Georgian Mkhedruli has uppercase forms but is its own titlecase.
  if ((code >= 0x10d0 && code <= 0x10fa) || (code >= 0x10fd && code <= 0x10ff)) return char;
  // Greek with iota subscript keeps the subscript instead of writing a capital iota.
  const subscript = String.fromCodePoint(0x345);
  const decomposed = char.normalize("NFD");
  const upper = char.toUpperCase();
  if (decomposed.length > 1 && decomposed.includes(subscript)) {
    // Uppercasing wrote the subscript as a trailing capital iota; put it back.
    const title = upper.slice(0, -1) + subscript;
    return upper.length === 2 ? title.normalize("NFC") : title;
  }
  // One character can uppercase to several: only the first cased one stays uppercase.
  const parts = [...upper];
  const head = parts.findIndex((part) => /\p{Cased}/u.test(part));
  return parts.map((part, i) => (i > head && head >= 0 ? part.toLowerCase() : part)).join("");
}

// str.title(): a new word starts after any uncased character, not only after a space.
function titleCase(text: string): string {
  const chars = [...text];
  return chars
    .map((char, i) => {
      if (i === 0 || !/\p{Cased}/u.test(chars[i - 1])) return titleChar(char);
      if (char !== "Σ") return char.toLowerCase();
      // Sigma takes its final form at the end of a word.
      const rest = chars.slice(i + 1).join("");
      return /^\p{Case_Ignorable}*\p{Cased}/u.test(rest) ? "σ" : "ς";
    })
    .join("");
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

// Python orders strings by code point; the default JavaScript sort uses UTF-16 units.
function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

// f"{value:.1f}": exact halves round to even, where toFixed() rounds them away from zero.
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.0`;
  // x.25 is the only exact half that rounds down to even; toFixed() handles x.75.
  if (Math.abs(value % 1) === 0.25) return (value - Math.sign(value) * 0.05).toFixed(1);
  return value.toFixed(1);
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort((a, b) => {
      const [first, second] = [people.get(a)!.hours, people.get(b)!.hours];
      if (first > second) return -1;
      if (first < second) return 1;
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
  // Invalid UTF-8 must fail the job, and a byte order mark must be kept, as in Python.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
