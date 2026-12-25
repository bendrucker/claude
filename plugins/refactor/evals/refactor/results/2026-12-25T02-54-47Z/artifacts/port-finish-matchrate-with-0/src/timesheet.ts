// Summarize a timesheet export into weekly hours per person.
//
// The output matches the Python script this was ported from. Where a JavaScript built-in
// differs from Python's (trim, Number, toFixed, sort, padEnd), a helper below is used instead.
import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// str.splitlines(): form feeds, bare carriage returns and Unicode separators also end a line.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/;

// str.strip(): unlike trim(), includes \x1c-\x1f and \x85 and leaves a byte order mark in place.
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const OUTER_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");

const DIGITS = "\\d(?:_?\\d)*";
const DECIMAL = new RegExp(`^[+-]?(?:${DIGITS}\\.?(?:${DIGITS})?|\\.${DIGITS})(?:e[+-]?${DIGITS})?$`, "i");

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

// date.fromisoformat(): YYYY-MM-DD, YYYYMMDD, and ISO week dates such as 2026-W02-1, for real
// calendar dates only. It ignores two trailing bytes after the compact forms.
function parseDay(text: string): Date | null {
  const compact = Buffer.byteLength(text) === 10 ? text.replace(/^(\d{8}|\d{4}W\d{3}).*$/s, "$1") : text;

  const calendar = /^(\d{4})-(\d\d)-(\d\d)$/.exec(compact) ?? /^(\d{4})(\d\d)(\d\d)$/.exec(compact);
  if (calendar) {
    const [, year, month, date] = calendar;
    const iso = `${year}-${month}-${date}`;
    const day = new Date(`${iso}T00:00:00Z`);
    // Some engines roll 02-30 over into March, so check that the date survived.
    const valid = year !== "0000" && !Number.isNaN(day.getTime()) && day.toISOString().startsWith(iso);
    return valid ? day : null;
  }

  const weekDate = /^(\d{4})-W(\d\d)(?:-(\d))?$/.exec(compact) ?? /^(\d{4})W(\d\d)(\d)?$/.exec(compact);
  if (weekDate) {
    const [year, week, weekday] = [weekDate[1], weekDate[2], weekDate[3] ?? "1"].map(Number);
    if (year < 1 || week < 1 || weekday < 1 || weekday > 7) return null;
    const january4 = new Date(`${weekDate[1]}-01-04T00:00:00Z`);
    const thursday = new Date(thursdayOf(january4).getTime() + (week - 1) * 7 * DAY_MS);
    if (thursday.getUTCFullYear() !== year) return null;
    const day = new Date(thursday.getTime() + (weekday - 4) * DAY_MS);
    return day.getUTCFullYear() > 9999 ? null : day;
  }

  return null;
}

// float(): allows 1_000, inf, nan and non-ASCII digits, and rejects "" and 0x10.
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  const special = /^([+-]?)(?:(inf|infinity)|nan)$/i.exec(ascii);
  if (special) return special[2] ? (special[1] === "-" ? -Infinity : Infinity) : NaN;
  return DECIMAL.test(ascii) ? Number(ascii.replaceAll("_", "")) : null;
}

// Unicode assigns decimal digits in consecutive runs of ten, each starting at zero.
function digitValue(digit: string): string {
  const codePoint = digit.codePointAt(0)!;
  let before = 0;
  while (/\p{Nd}/u.test(String.fromCodePoint(codePoint - before - 1))) before++;
  return String(before % 10);
}

// The Thursday of a day's Monday-to-Sunday week decides which ISO year and week it is in.
function thursdayOf(day: Date): Date {
  const daysSinceMonday = (day.getUTCDay() + 6) % 7;
  return new Date(day.getTime() + (3 - daysSinceMonday) * DAY_MS);
}

function isoWeek(day: Date): number {
  const thursday = thursdayOf(day);
  const january1 = new Date(thursday).setUTCMonth(0, 1);
  return Math.floor((thursday.getTime() - january1) / DAY_MS / 7) + 1;
}

// str.title(): a letter starts a word whenever the character before it is not a letter, so
// "data-eng" becomes "Data-Eng" and "o'brien" becomes "O'Brien".
function titleCase(text: string): string {
  let out = "";
  let inWord = false;
  let index = 0;
  for (const char of text) {
    if (!inWord) out += titleChar(char);
    // Lowercasing with the rest of the text lets toLowerCase() pick the word-final sigma.
    else if (char === "Σ") out += `a${text.slice(index)}`.toLowerCase()[1];
    else out += char.toLowerCase();
    inWord = /\p{Cased}/u.test(char);
    index += char.length;
  }
  return out;
}

// Unicode titlecase, which differs from uppercase for a few characters: ß is "Ss", not "SS".
function titleChar(char: string): string {
  if (/[\u10d0-\u10ff]/.test(char)) return char; // Georgian has no titlecase
  if (/[Ǆǅǆ]/.test(char)) return "ǅ";
  if (/[Ǉǈǉ]/.test(char)) return "ǈ";
  if (/[Ǌǋǌ]/.test(char)) return "ǋ";
  if (/[Ǳǲǳ]/.test(char)) return "ǲ";
  const upper = char.toUpperCase();
  if (upper.length === char.length || char === "ŉ") return upper;
  // Greek iota subscripts stay subscripts rather than becoming a capital iota. Unicode composes
  // the result into one character, except for the three letters that also carry a circumflex.
  if (char.normalize("NFD").includes("\u0345")) return `${upper.slice(0, -1)}\u0345`.normalize(upper.length === 2 ? "NFC" : "NFD");
  return upper[0] + upper.slice(1).toLowerCase();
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

// Code point order, which is also UTF-8 byte order. The default sort compares UTF-16 units.
function compareText(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

// format(value, ".1f"): exact ties round to the even digit, so 8.25 is "8.2". toFixed() gives "8.3".
function formatHours(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  const size = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`; // toFixed() would switch to an exponent
  // In binary only .25 and .75 are exact ties, and .75 already rounds to the even .8.
  if (size % 1 === 0.25) return `${sign}${Math.floor(size)}.2`;
  return `${sign}${size.toFixed(1)}`;
}

function padName(name: string): string {
  return name + " ".repeat(Math.max(0, 12 - [...name].length));
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = [...weeks.get(week)!].sort(
      ([nameA, a], [nameB, b]) => b.hours - a.hours || compareText(nameA.toLowerCase(), nameB.toLowerCase()),
    );
    for (const [name, { hours, projects }] of people) {
      total += hours;
      out.push(`  ${padName(name)} ${formatHours(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 rather than mailing a summary with replacement characters in it.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
