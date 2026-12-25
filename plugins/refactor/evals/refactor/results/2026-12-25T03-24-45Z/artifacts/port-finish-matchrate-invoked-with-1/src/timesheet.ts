import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// The helpers below reproduce the Python built-ins that legacy/timesheet.py relied on.
// The JavaScript equivalents differ in ways that change the report.

// str.splitlines() boundaries.
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c-\\x1e\\x85\\u2028\\u2029]");

// str.strip() whitespace. Unlike String.trim(), it keeps a byte order mark.
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const EDGE_SPACE = new RegExp(`^${SPACE}+|(?<!${SPACE})${SPACE}+$`, "g");
const strip = (text: string): string => text.replace(EDGE_SPACE, "");

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC() reads years 0-99 as 1900-1999
  return date;
}

const addDays = (date: Date, days: number): Date => new Date(date.getTime() + days * 86_400_000);
const isoWeekday = (date: Date): number => date.getUTCDay() || 7;

// datetime.date.isocalendar()[1]
function weekOf(day: Date): number {
  const thursday = addDays(day, 4 - isoWeekday(day));
  const start = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / (7 * 86_400_000)) + 1;
}

// datetime.date.fromisoformat(): calendar and week dates, with or without dashes.
function parseDate(text: string): Date | undefined {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  const weekly = /^(\d{4})(-?)W(\d\d)(?:\2(\d))?$/.exec(text);
  let date: Date;
  if (calendar) {
    const [year, month, day] = [calendar[1], calendar[3], calendar[4]].map(Number);
    date = utcDate(year, month, day);
    if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined;
  } else if (weekly) {
    const [year, week, weekday] = [weekly[1], weekly[3], weekly[4] ?? "1"].map(Number);
    if (week < 1 || weekday < 1 || weekday > 7) return undefined;
    const january4 = utcDate(year, 1, 4); // always in week 1
    const monday = addDays(january4, (week - 1) * 7 + 1 - isoWeekday(january4));
    if (weekOf(monday) !== week) return undefined;
    date = addDays(monday, weekday - 1);
  } else {
    return undefined;
  }
  const year = date.getUTCFullYear();
  return year >= 1 && year <= 9999 ? date : undefined;
}

function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let first = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(first - 1))) first--;
  return String((code - first) % 10);
}

// float(): accepts "inf", "nan", digit underscores and non-ASCII digits; rejects "" and "0x10".
function parseHours(text: string): number | undefined {
  const special = /^([+-]?)(inf|infinity|nan)$/i.exec(text);
  if (special) {
    if (special[2].toLowerCase() === "nan") return NaN;
    return special[1] === "-" ? -Infinity : Infinity;
  }
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  const digits = "\\d+(?:_\\d+)*";
  const float = new RegExp(`^[+-]?(?:${digits}(?:\\.(?:${digits})?)?|\\.${digits})(?:e[+-]?${digits})?$`, "i");
  return float.test(ascii) ? Number(ascii.replaceAll("_", "")) : undefined;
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
    if (day === undefined || hours === undefined) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

// The title case of one character, which is not always its upper case.
function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(0x1c5 + 3 * Math.floor((code - 0x1c4) / 3));
  if (code >= 0x1f1 && code <= 0x1f3) return "ǲ";
  if (code >= 0x10d0 && code <= 0x10ff) return char; // Georgian
  if (code === 0x149) return char.toUpperCase(); // "ŉ" -> "ʼN"
  // Greek with iota subscript
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCodePoint(code | 8);
  if (code === 0x1fb3 || code === 0x1fc3 || code === 0x1ff3) return String.fromCodePoint(code + 9);
  if (code === 0x1fbc || code === 0x1fcc || code === 0x1ffc) return char;
  const [first, ...rest] = char.toUpperCase();
  // An expansion such as "ß" -> "SS" titles as "Ss". A combining iota stays combining.
  return first + rest.join("").replace(/Ι/g, "ͅ").toLowerCase();
}

// str.title(): a new word starts after any uncased character, so "web-app" -> "Web-App".
export function titleCase(text: string): string {
  let result = "";
  let previousCased = false;
  let index = 0;
  for (const char of text) {
    if (!previousCased) result += titleChar(char);
    else if (char !== "Σ") result += char.toLowerCase();
    else {
      // Final sigma depends on the surrounding letters.
      const before = /\p{Cased}\p{Case_Ignorable}*$/u.test(text.slice(0, index));
      const after = /^\p{Case_Ignorable}*\p{Cased}/u.test(text.slice(index + 1));
      result += before && !after ? "ς" : "σ";
    }
    previousCased = /\p{Cased}/u.test(char);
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

// Python orders strings by code point, not by locale or UTF-16 code unit.
function byCodePoint(a: string, b: string): number {
  const left = Array.from(a, (c) => c.codePointAt(0)!);
  const right = Array.from(b, (c) => c.codePointAt(0)!);
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return left.length - right.length;
}

// Python's ".1f": exact ties round to even (0.25 -> "0.2"), where toFixed() rounds them up.
export function formatHours(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.0`;
  const quarters = Math.abs(value) * 4;
  if (!Number.isInteger(quarters) || quarters % 2 === 0) return value.toFixed(1);
  let tenths = (BigInt(quarters) * 5n - 1n) / 2n;
  if (tenths % 2n === 1n) tenths++;
  return `${value < 0 ? "-" : ""}${tenths / 10n}.${tenths % 10n}`;
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort(
      (a, b) => people.get(b)!.hours - people.get(a)!.hours || byCodePoint(a.toLowerCase(), b.toLowerCase()),
    );
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // in printed order: float addition order affects the result
      const padded = name + " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${padded} ${formatHours(hours).padStart(5)}  ${[...projects].sort(byCodePoint).join(", ")}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Like Python: invalid UTF-8 is an error, and a byte order mark is part of the text.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const path = process.argv[2];
  const text = decoder.decode(path === undefined ? await Bun.stdin.bytes() : readFileSync(path));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
