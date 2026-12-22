import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// The helpers below follow Python's text, number, and date rules, which differ
// from the closest JavaScript built-ins.

// str.splitlines() and str.strip(). Unlike trim(), strip() keeps a BOM.
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c\\x1d\\x1e\\x85\\u2028\\u2029]");
const SPACE = "[\\t\\n\\v\\f\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const LEADING_SPACE = new RegExp(`^${SPACE}+`);
const ONE_SPACE = new RegExp(`^${SPACE}$`);

function strip(text: string): string {
  let end = text.length;
  while (end > 0 && ONE_SPACE.test(text[end - 1])) end--;
  return text.slice(0, end).replace(LEADING_SPACE, "");
}

// float(): any Unicode decimal digit, "_" between digits, inf and nan; no "" or hex.
const DIGITS = "\\d(?:_?\\d)*";
const FLOAT = new RegExp(
  `^[+-]?(?:(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?|inf(?:inity)?|nan)$`,
  "i",
);

// Unicode decimal digits come in contiguous runs of ten that start at zero.
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  if (!FLOAT.test(ascii)) return null;
  const plain = ascii.replaceAll("_", "").toLowerCase();
  if (plain.endsWith("nan")) return NaN;
  if (plain.includes("inf")) return plain.startsWith("-") ? -Infinity : Infinity;
  return Number(plain);
}

const DAY_MS = 86_400_000;

function utc(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC would read year 26 as 1926
  return date;
}

const addDays = (date: Date, days: number): Date => new Date(date.getTime() + days * DAY_MS);
const sinceMonday = (date: Date): number => (date.getUTCDay() + 6) % 7;

// date.fromisoformat() since Python 3.11: calendar or week date, dashes optional.
function parseDay(text: string): Date | null {
  let date: Date;
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  const week = /^(\d{4})(-?)W(\d\d)(?:\2(\d))?$/.exec(text);
  if (calendar) {
    const [year, month, day] = [calendar[1], calendar[3], calendar[4]].map(Number);
    date = utc(year, month, day);
    if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  } else if (week) {
    const [year, number, weekday] = [week[1], week[3], week[4] ?? "1"].map(Number);
    const jan4 = utc(year, 1, 4);
    const monday = addDays(jan4, (number - 1) * 7 - sinceMonday(jan4));
    if (number < 1 || weekday < 1 || weekday > 7 || addDays(monday, 3).getUTCFullYear() !== year) return null;
    date = addDays(monday, weekday - 1);
  } else {
    return null;
  }
  return date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999 ? date : null;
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

// ISO 8601 week number: the week belongs to the year that holds its Thursday.
function weekOf(day: Date): number {
  const thursday = addDays(day, 3 - sinceMonday(day));
  const jan1 = utc(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - jan1.getTime()) / DAY_MS / 7) + 1;
}

function titleChar(char: string): string {
  // Digraphs have a titlecase form distinct from their uppercase form.
  const digraph = ["Ǆǅǆ", "Ǉǈǉ", "Ǌǋǌ", "Ǳǲǳ"].find((forms) => forms.includes(char));
  if (digraph) return digraph[1];
  if (/[ა-ჿ]/.test(char)) return char; // Georgian has no titlecase
  // Greek with iota subscript titlecases to one code point, not two letters.
  if (/[ᾀ-ᾯ]/.test(char)) return String.fromCodePoint(char.codePointAt(0)! & ~8 | 8);
  if ("ᾳῃῳ".includes(char) || "ᾼῌῼ".includes(char)) return "ᾼῌῼ"["ᾳῃῳᾼῌῼ".indexOf(char) % 3];
  const [first, ...rest] = char.toUpperCase();
  const tail = rest.join("");
  // "ᾲ" and friends keep the subscript as a combining mark rather than a capital iota.
  if (tail.endsWith("Ι") && char.normalize("NFD").includes("ͅ")) return first + tail.slice(0, -1) + "ͅ";
  // "ŉ" uppercases to an apostrophe then "N"; the letter is what gets the capital.
  return first + (/\p{Cased}/u.test(first) ? tail.toLowerCase() : tail);
}

// str.title(): a letter is capitalized when the character before it has no case,
// so "data-eng" becomes "Data-Eng".
function titleCase(text: string): string {
  let out = "";
  let afterCased = false;
  let index = 0;
  for (const char of text) {
    index += char.length;
    if (!afterCased) out += titleChar(char);
    else if (char === "Σ") out += /^\p{Case_Ignorable}*(?!\p{Case_Ignorable})\p{Cased}/u.test(text.slice(index)) ? "σ" : "ς";
    else out += char.toLowerCase();
    afterCased = /\p{Cased}/u.test(char);
  }
  return out;
}

// Python orders strings by code point; sort() and localeCompare() do not.
function compare(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < left.length && i < right.length; i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

// Python's ".1f": exact ties round to even, where toFixed() rounds them up.
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  const sign = value < 0 || Object.is(value, -0) ? "-" : "";
  const size = Math.abs(value);
  if (size === Infinity) return `${sign}inf`;
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`;
  const isTie = Number.isInteger(size * 4) && !Number.isInteger(size * 2);
  if (!isTie) return sign + size.toFixed(1);
  const whole = Math.floor(size);
  return `${sign}${whole}.${size - whole === 0.25 ? 2 : 8}`;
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

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort(
      (a, b) => people.get(b)!.hours - people.get(a)!.hours || compare(a.toLowerCase(), b.toLowerCase()),
    );
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // in print order: float addition depends on it
      const padded = name + " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${padded} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(compare).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8, and keep a BOM, as Python's utf-8 codec does.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const { entries, skipped } = parse(decoder.decode(readFileSync(process.argv[2] ?? 0)));
  process.stdout.write(render(summarize(entries), skipped));
}
