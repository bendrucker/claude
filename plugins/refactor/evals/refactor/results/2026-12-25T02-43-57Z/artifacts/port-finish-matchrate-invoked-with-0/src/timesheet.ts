import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// Form feeds and Unicode separators end a line too, not just \n.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\p{Zl}\p{Zp}]/u;

// Unlike String.trim, this keeps a byte order mark and drops \x1c-\x1f and \x85.
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const OUTER_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");

function strip(text: string): string {
  return text.replace(OUTER_SPACE, "");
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
    if (day === null || hours === null) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

function utcDay(year: number, month: number, day: number): Date {
  // Date.UTC would read years 0-99 as 1900-1999.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

/** Reads the ISO 8601 calendar and week dates, or returns null if the text is not a real day. */
function parseDay(field: string): Date | null {
  // Two extra bytes after a compact date, such as the hour in "2026010512", are ignored.
  const text = Buffer.byteLength(field) === 10 ? field.replace(/^(\d{4}(?:\d{4}|W\d{3}))[^]+$/, "$1") : field;
  const calendar = /^(\d{4})(?:-(\d\d)-(\d\d)|(\d\d)(\d\d))$/.exec(text);
  if (calendar) {
    const year = Number(calendar[1]);
    const month = Number(calendar[2] ?? calendar[4]);
    const day = utcDay(year, month, Number(calendar[3] ?? calendar[5]));
    // An out-of-range month or day rolls over into another month.
    return year >= 1 && day.getUTCFullYear() === year && day.getUTCMonth() === month - 1 ? day : null;
  }
  const weekDate = /^(\d{4})(?:-W(\d\d)(?:-([1-7]))?|W(\d\d)([1-7])?)$/.exec(text);
  if (weekDate) {
    const year = Number(weekDate[1]);
    const week = Number(weekDate[2] ?? weekDate[4]);
    const weekday = Number(weekDate[3] ?? weekDate[5] ?? 1);
    const jan4 = utcDay(year, 1, 4); // always in week 1
    const day = utcDay(year, 1, 4 - ((jan4.getUTCDay() + 6) % 7) + (week - 1) * 7 + weekday - 1);
    const inYear = isoWeek(day).year === year && isoWeek(day).week === week;
    return year >= 1 && inYear && day.getUTCFullYear() <= 9999 ? day : null;
  }
  return null;
}

/** Reads a decimal number in any script's digits, or returns null. Blank and hex are not numbers. */
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  const special = /^([+-]?)(?:(inf(?:inity)?)|nan)$/i.exec(ascii);
  if (special) return special[2] ? Number(`${special[1]}Infinity`) : NaN;
  const digits = "\\d(?:_?\\d)*";
  const decimal = new RegExp(`^[+-]?(?:${digits}(?:\\.(?:${digits})?)?|\\.${digits})(?:e[+-]?${digits})?$`, "i");
  return decimal.test(ascii) ? Number(ascii.replaceAll("_", "")) : null;
}

function digitValue(digit: string): string {
  // Unicode encodes each script's digits as a consecutive run from 0 to 9.
  const code = digit.codePointAt(0)!;
  let zero = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
  return String((code - zero) % 10);
}

/** ISO 8601 week: the week belongs to the year that holds its Thursday. */
function isoWeek(day: Date): { year: number; week: number } {
  const thursday = new Date(day.getTime() + (3 - ((day.getUTCDay() + 6) % 7)) * DAY_MS);
  const year = thursday.getUTCFullYear();
  const dayOfYear = (thursday.getTime() - utcDay(year, 1, 1).getTime()) / DAY_MS;
  return { year, week: Math.floor(dayOfYear / 7) + 1 };
}

/** Capitalizes each letter that does not follow another letter, so "o'brien" becomes "O'Brien". */
function titleCase(text: string): string {
  let out = "";
  let end = 0;
  let afterLetter = false;
  for (const char of text) {
    const start = end;
    end += char.length;
    if (!afterLetter) out += titleChar(char);
    else if (char === "Σ") out += isFinalSigma(text.slice(0, start), text.slice(end)) ? "ς" : "σ";
    else out += char.toLowerCase();
    afterLetter = /\p{Cased}/u.test(char);
  }
  return out;
}

function isFinalSigma(before: string, after: string): boolean {
  return /\p{Cased}\p{Case_Ignorable}*$/u.test(before) && !/^\p{Case_Ignorable}*\p{Cased}/u.test(after);
}

// JavaScript has no titlecase mapping, and uppercase differs from it for ligatures such as "ß" -> "Ss".
function titleChar(char: string): string {
  if (/[\p{Lt}ა-ჿ]/u.test(char)) return char; // Georgian has no titlecase
  const upper = char.toUpperCase();
  if (/^[ǄǇǊǱ]$/.test(upper)) return String.fromCodePoint(upper.codePointAt(0)! + 1);
  if (upper.length === char.length || char === "ŉ") return upper;
  if (upper.endsWith("Ι")) {
    // Greek iota subscript stays a subscript.
    const subscript = upper.slice(0, -1) + String.fromCodePoint(0x345);
    return subscript.length === 2 ? subscript.normalize("NFC") : subscript;
  }
  return upper.charAt(0) + upper.slice(1).toLowerCase();
}

export function summarize(entries: Entry[]): Weeks {
  const weeks: Weeks = new Map();
  for (const { day, person, hours, project } of entries) {
    const { week } = isoWeek(day);
    if (!weeks.has(week)) weeks.set(week, new Map());
    const people = weeks.get(week)!;
    if (!people.has(person)) people.set(person, { hours: 0, projects: new Set() });
    const slot = people.get(person)!;
    slot.hours += hours;
    slot.projects.add(titleCase(project));
  }
  return weeks;
}

/** Orders by code point. `<` alone compares UTF-16 units, which misplaces emoji. */
function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < left.length && i < right.length; i++) {
    if (left[i] !== right[i]) return left[i].codePointAt(0)! - right[i].codePointAt(0)!;
  }
  return left.length - right.length;
}

/** Formats one decimal, with exact ties going to the even digit. toFixed rounds them up. */
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value < 0 ? "-inf" : "inf";
  const size = Math.abs(value);
  // toFixed switches to exponents at 1e21, where every number is whole.
  if (size >= 1e21) return `${BigInt(value)}.0`;
  // Only .25 and .75 are exact ties, and toFixed already takes .75 to .8.
  if (size % 1 === 0.25) return `${value < 0 ? "-" : ""}${Math.floor(size)}.2`;
  return value.toFixed(1);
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
      // Sum in printed order: float addition in another order can round differently.
      total += hours;
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 rather than mail out replacement characters.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
