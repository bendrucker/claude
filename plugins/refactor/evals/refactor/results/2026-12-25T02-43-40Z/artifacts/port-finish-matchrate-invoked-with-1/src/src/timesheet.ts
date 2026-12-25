import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// The line breaks and whitespace that Python's str.splitlines() and str.strip() recognize.
// They differ from JavaScript's: a byte order mark is not whitespace here.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u{2028}\u{2029}]/u;
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u{1680}\\u{2000}-\\u{200a}\\u{2028}\\u{2029}\\u{202f}\\u{205f}\\u{3000}]";
const EDGE_SPACE = new RegExp(`^${SPACE}+|(?<!${SPACE})${SPACE}+$`, "gu");

const strip = (text: string): string => text.replace(EDGE_SPACE, "");

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // unlike Date.UTC, keeps years below 100 as written
  return date;
}

// The forms date.fromisoformat() accepts: a calendar date or an ISO week date, with or without dashes.
function parseDay(text: string): Date | undefined {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const [year, month, day] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const date = utcDate(year, month, day);
    const valid = year >= 1 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
    return valid ? date : undefined;
  }
  const weekDate = /^(\d{4})(-?)W(\d\d)(?:\2(\d))?$/.exec(text);
  if (!weekDate) return undefined;
  const [year, week, weekday] = [weekDate[1], weekDate[3], weekDate[4] ?? "1"].map(Number);
  const jan4 = utcDate(year, 1, 4); // always in week 1
  const date = utcDate(year, 1, 4 - ((jan4.getUTCDay() + 6) % 7) + (week - 1) * 7 + weekday - 1);
  const lastWeek = isoWeek(utcDate(year, 12, 28));
  const valid = year >= 1 && week >= 1 && week <= lastWeek && weekday >= 1 && weekday <= 7;
  return valid && date.getUTCFullYear() <= 9999 ? date : undefined;
}

// The value of any Unicode decimal digit; each script's digits are a consecutive run from zero.
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let first = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(first - 1))) first--;
  return String((code - first) % 10);
}

// The strings float() accepts. Number() differs: it reads "" as 0 and allows "0x10".
function parseHours(text: string): number | undefined {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  const special = /^([+-]?)(inf|infinity|nan)$/i.exec(ascii);
  if (special) {
    if (special[2].toLowerCase() === "nan") return NaN;
    return special[1] === "-" ? -Infinity : Infinity;
  }
  const digits = "\\d(?:_?\\d)*";
  const decimal = new RegExp(`^[+-]?(?:${digits}(?:\\.(?:${digits})?)?|\\.${digits})(?:e[+-]?${digits})?$`, "i");
  return decimal.test(ascii) ? Number(ascii.replaceAll("_", "")) : undefined;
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

// ISO 8601 week number: the week belongs to the year that holds its Thursday.
function isoWeek(day: Date): number {
  const thursday = new Date(day.getTime());
  thursday.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7) + 3);
  const start = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / (7 * 86_400_000)) + 1;
}

const CASED = /\p{Cased}/u;

function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  // Digraphs and Greek iota-subscript letters have a title case distinct from upper case.
  if (/[\u{1c4}-\u{1cc}\u{1f1}-\u{1f3}]/u.test(char)) {
    return String.fromCharCode(code >= 0x1f1 ? 0x1f2 : 0x1c5 + 3 * Math.floor((code - 0x1c4) / 3));
  }
  if (/[\u{10d0}-\u{10ff}]/u.test(char)) return char; // Georgian has no title case
  if (/[\u{1f80}-\u{1faf}]/u.test(char)) return String.fromCharCode(code | 8);
  if (/[\u{1fb3}\u{1fbc}\u{1fc3}\u{1fcc}\u{1ff3}\u{1ffc}]/u.test(char)) {
    return String.fromCharCode((code & ~0xf) | 0xc);
  }
  // Ligatures upper-case to several characters; only the first cased one stays capital.
  const upper = [...char.toUpperCase()];
  const keep = upper.findIndex((c) => CASED.test(c)) + 1;
  const tail = upper.slice(keep).join("").replaceAll("\u{399}", "\u{345}").toLowerCase();
  return upper.slice(0, keep).join("") + tail;
}

// Python's str.title(): a letter is capitalized whenever the character before it has no case,
// so "data-eng" becomes "Data-Eng".
function titleCase(text: string): string {
  const chars = [...text];
  return chars
    .map((char, i) => {
      if (i === 0 || !CASED.test(chars[i - 1])) return titleChar(char);
      if (char !== "\u{3a3}") return char.toLowerCase();
      // A capital sigma that ends a word takes its final form.
      const before = /\p{Cased}\p{Case_Ignorable}*$/u.test(chars.slice(0, i).join(""));
      const after = /^\p{Case_Ignorable}*\p{Cased}/u.test(chars.slice(i + 1).join(""));
      return before && !after ? "\u{3c2}" : "\u{3c3}";
    })
    .join("");
}

// Python orders strings by code point; UTF-8 bytes sort the same way.
const compare = (a: string, b: string): number => Buffer.compare(Buffer.from(a), Buffer.from(b));

// Python's f"{value:.1f}". toFixed() differs on exact ties (0.25), negative zero, and non-finite values.
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  const sign = value < 0 || Object.is(value, -0) ? "-" : "";
  const size = Math.abs(value);
  if (size === Infinity) return `${sign}inf`;
  if (size >= 2 ** 52) return `${sign}${BigInt(size)}.0`;
  // Only quarters can fall exactly halfway between two tenths; Python rounds those to even.
  if (Number.isInteger(size * 4) && !Number.isInteger(size * 2)) {
    const below = Math.floor(size * 10);
    const tenths = below + (below % 2);
    return `${sign}${Math.floor(tenths / 10)}.${tenths % 10}`;
  }
  return `${sign}${size.toFixed(1)}`;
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

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort((a, b) => {
      const [first, second] = [people.get(a)!.hours, people.get(b)!.hours];
      if (first !== second) return second > first ? 1 : -1;
      return compare(a.toLowerCase(), b.toLowerCase());
    });
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // added in print order, so floating-point rounding matches
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(compare).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Invalid UTF-8 fails the run instead of being replaced, and a byte order mark is kept.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
