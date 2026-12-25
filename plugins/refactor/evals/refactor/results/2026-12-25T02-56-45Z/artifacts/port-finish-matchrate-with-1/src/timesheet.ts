import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// The output must match the Python script this replaced, so the helpers below
// follow Python's rules where JavaScript's built-ins differ.

// str.splitlines() and str.strip(). Unlike trim(), strip() keeps a byte order mark.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u{2028}\u{2029}]/u;
const SPACE = "[\\t-\\r\\x1c- \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const LEADING_SPACE = new RegExp(`^${SPACE}+`);
const TRAILING_SPACE = new RegExp(`(?<!${SPACE})${SPACE}+$`);

function strip(text: string): string {
  return text.replace(LEADING_SPACE, "").replace(TRAILING_SPACE, "");
}

// float(): accepts digit underscores, non-ASCII digits, "inf" and "nan", but not
// empty strings or 0x/0o/0b literals.
const DIGITS = "\\p{Nd}(?:_?\\p{Nd})*";
const FLOAT = new RegExp(
  `^[+-]?(?:(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:[eE][+-]?${DIGITS})?|[iI][nN][fF](?:[iI][nN][iI][tT][yY])?|[nN][aA][nN])$`,
  "u",
);

function digitValue(digit: string): string {
  // Decimal digits come in contiguous runs of ten, each starting at zero.
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

function parseHours(text: string): number | null {
  if (!FLOAT.test(text)) return null;
  const ascii = text.replace(/_/g, "").replace(/\p{Nd}/gu, digitValue).toLowerCase();
  if (ascii.endsWith("nan")) return NaN;
  if (/inf(inity)?$/.test(ascii)) return ascii.startsWith("-") ? -Infinity : Infinity;
  return Number(ascii);
}

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC() reads years 0-99 as 1900-1999
  return date;
}

// ISO 8601 week number: the week belongs to the year that holds its Thursday.
function weekOf(day: Date): number {
  const thursday = new Date(day);
  thursday.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7) + 3);
  const start = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / (7 * 86_400_000)) + 1;
}

// date.fromisoformat(): YYYY-MM-DD, YYYYMMDD, YYYY-Www[-D] or YYYYWww[D].
// CPython checks the UTF-8 length and then ignores anything after a complete
// date, so "2026030305" reads as 2026-03-03.
function parseDay(text: string): Date | null {
  if (![7, 8, 10].includes(Buffer.byteLength(text))) return null;
  const match = /^(\d{4})(-?)(?:(\d\d)\2(\d\d)|W(\d\d)(?:\2(\d))?)/.exec(text);
  if (!match) return null;
  const [matched, yearText, , month, dayOfMonth, week, weekday] = match;
  // A week date without a weekday must end there.
  if (week !== undefined && weekday === undefined && matched !== text) return null;
  const year = Number(yearText);
  if (year === 0) return null;
  if (week === undefined) {
    const date = utcDate(year, Number(month), Number(dayOfMonth));
    const valid = date.getUTCMonth() === Number(month) - 1 && date.getUTCDate() === Number(dayOfMonth);
    return valid ? date : null;
  }
  const isoDay = Number(weekday ?? 1);
  if (Number(week) === 0 || isoDay < 1 || isoDay > 7) return null;
  // January 4th is always in week 1.
  const jan4 = utcDate(year, 1, 4);
  const offset = (Number(week) - 1) * 7 + isoDay - 1 - ((jan4.getUTCDay() + 6) % 7);
  const date = utcDate(year, 1, 4 + offset);
  const valid = weekOf(date) === Number(week) && date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999;
  return valid ? date : null;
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

// str.title() capitalizes after any uncased character: "web-app" -> "Web-App".
function titleChar(char: string): string {
  if (/\p{Lt}/u.test(char)) return char;
  const code = char.codePointAt(0)!;
  // Georgian has upper case forms, but they are not used for title case.
  if (code >= 0x10d0 && code <= 0x10ff) return char;
  // The DŽ, LJ, NJ and DZ digraphs have a title form distinct from upper case.
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(0x1c5 + Math.floor((code - 0x1c4) / 3) * 3);
  if (code >= 0x1f1 && code <= 0x1f3) return "ǲ";
  // Greek letters with iota subscript title-case to a single character.
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCodePoint(code & ~8 | 8);
  if (code === 0x1fb3 || code === 0x1fc3 || code === 0x1ff3) return String.fromCodePoint(code + 9);
  const upper = char.toUpperCase();
  // Expansions such as "ß" -> "SS" keep only the first cased letter capitalized.
  const head = /^\P{Cased}*\p{Cased}/u.exec(upper)?.[0] ?? upper;
  return head + upper.slice(head.length).toLowerCase().replace("ι", "\u{345}");
}

function titleCase(text: string): string {
  let result = "";
  let afterCased = false;
  let index = 0;
  for (const char of text) {
    if (!afterCased) {
      result += titleChar(char);
    } else if (char === "Σ") {
      // Final sigma depends on its neighbors.
      const final = !/^\p{Case_Ignorable}*\p{Cased}/u.test(text.slice(index + 1));
      result += final ? "ς" : "σ";
    } else {
      result += char.toLowerCase();
    }
    afterCased = /\p{Cased}/u.test(char);
    index += char.length;
  }
  return result;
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

// Python orders strings by code point, not by locale or UTF-16 unit.
function compareCodePoints(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

// Python's ".1f": exact ties round to even, where toFixed() rounds them up.
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.0`; // toFixed() switches to exponents
  // The only ties that round down are those ending in .25.
  if (Math.abs(value * 4) % 4 === 1) return (Math.trunc(value * 10) / 10).toFixed(1);
  return value.toFixed(1);
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort((a, b) => {
      const left = people.get(a)!.hours;
      const right = people.get(b)!.hours;
      if (left > right) return -1;
      if (left < right) return 1;
      return compareCodePoints(a.toLowerCase(), b.toLowerCase());
    });
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // in printed order, so float rounding matches
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      const list = [...projects].sort(compareCodePoints).join(", ");
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${list}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 instead of mailing replacement characters.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
