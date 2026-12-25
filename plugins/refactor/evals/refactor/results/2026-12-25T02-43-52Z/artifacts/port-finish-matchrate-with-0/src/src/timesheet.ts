import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// The line breaks and whitespace of Python's str.splitlines() and str.strip().
// JavaScript's trim() differs: it strips a BOM and keeps \x1c-\x1f and \x85.
// \p{Zl} and \p{Zp} are the Unicode line and paragraph separators.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\p{Zl}\p{Zp}]/u;
const SPACE = String.raw`[\t-\r\x1c-\x1f\x85\p{Z}]`;
const EDGE_SPACE = new RegExp(`^${SPACE}+|(?<!${SPACE})${SPACE}+$`, "gu");

const strip = (text: string): string => text.replace(EDGE_SPACE, "");

const FLOAT = /^[+-]?(inf(inity)?|nan|(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?)$/i;
const DIGIT = /\p{Nd}/u;

// Decimal digits come in runs of ten code points that start at zero.
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (DIGIT.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

// Accepts what Python's float() accepts, and returns null for everything else.
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, digitValue).replace(/(?<=\d)_(?=\d)/g, "");
  if (!FLOAT.test(ascii)) return null;
  const lower = ascii.toLowerCase();
  if (lower.endsWith("nan")) return NaN;
  if (lower.includes("inf")) return lower.startsWith("-") ? -Infinity : Infinity;
  return Number(ascii);
}

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC() reads years 0-99 as 1900-1999
  return date;
}

const mondayBased = (day: Date): number => (day.getUTCDay() + 6) % 7;

// ISO 8601 week number, as in Python's date.isocalendar().
function weekOf(day: Date): number {
  const thursday = new Date(day);
  thursday.setUTCDate(day.getUTCDate() - mondayBased(day) + 3);
  const start = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / (7 * 86_400_000)) + 1;
}

// Accepts the forms Python's date.fromisoformat() accepts: YYYY-MM-DD, YYYYMMDD,
// YYYY-Www[-D], and YYYYWww[D].
function parseDay(text: string): Date | null {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  const weekly = /^(\d{4})(-?)W(\d\d)(?:\2(\d))?$/.exec(text);
  const year = Number((calendar ?? weekly)?.[1]);
  if (!year) return null;
  if (calendar) {
    const [month, dayOfMonth] = [Number(calendar[3]), Number(calendar[4])];
    const date = utcDate(year, month, dayOfMonth);
    return date.getUTCMonth() === month - 1 && date.getUTCDate() === dayOfMonth ? date : null;
  }
  const [week, weekday] = [Number(weekly![3]), Number(weekly![4] ?? 1)];
  if (week < 1 || weekday < 1 || weekday > 7) return null;
  const jan4 = utcDate(year, 1, 4);
  const date = utcDate(year, 1, 4 - mondayBased(jan4) + (week - 1) * 7 + weekday - 1);
  // A week 53 that the year doesn't have lands in another week.
  return weekOf(date) === week && date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999 ? date : null;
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

// The titlecase form of one character, which JavaScript has no method for.
function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  // Digraphs such as U+01C6 have a titlecase form distinct from their uppercase.
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(0x1c5 + Math.floor((code - 0x1c4) / 3) * 3);
  if (code >= 0x1f1 && code <= 0x1f3) return String.fromCodePoint(0x1f2);
  if (code >= 0x10d0 && code <= 0x10ff) return char; // Georgian
  // Greek with a subscript iota.
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCodePoint(code | 8);
  if (code === 0x1fb3 || code === 0x1fc3 || code === 0x1ff3) return String.fromCodePoint(code + 9);
  if (code === 0x1fbc || code === 0x1fcc || code === 0x1ffc) return char;
  const upper = char.toUpperCase();
  // U+0149 uppercases to an apostrophe and N, where the N is the letter to capitalize.
  if (upper.length === char.length || code === 0x149) return upper;
  // Ligatures and the like: capitalize the first letter only. A Greek trailing iota stays subscript.
  const [first, ...rest] = upper;
  return first + rest.join("").toLowerCase().replace(/ι$/, "ͅ");
}

// Python's str.title(): a letter is capitalized when the character before it has no case,
// so "o'brien data-eng" becomes "O'Brien Data-Eng".
function titleCase(text: string): string {
  let result = "";
  let previousCased = false;
  let index = 0;
  for (const char of text) {
    if (!previousCased) result += titleChar(char);
    else if (char === "Σ") {
      // A capital sigma lowercases to its final form at the end of a word.
      const final = !/^\p{Case_Ignorable}*\p{Cased}/u.test(text.slice(index + 1));
      result += final ? "ς" : "σ";
    } else result += char.toLowerCase();
    previousCased = /\p{Cased}/u.test(char);
    index += char.length;
  }
  return result;
}

// Python orders strings by code point. The default JavaScript sort orders by UTF-16 unit.
function compareText(a: string, b: string): number {
  const [left, right] = [[...a], [...b]];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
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

// One decimal place, formatted as Python's "{:.1f}".
function fixed1(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.0`;
  // Python rounds an exact tie (x.25, x.75) to the even digit; toFixed() rounds it away from zero.
  if (Number.isInteger(value * 4) && !Number.isInteger(value * 2)) {
    const below = Math.floor(value * 10);
    return ((below % 2 === 0 ? below : below + 1) / 10).toFixed(1);
  }
  return value.toFixed(1);
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort((a, b) => {
      const [left, right] = [people.get(a)!.hours, people.get(b)!.hours];
      if (left > right) return -1;
      if (left < right) return 1;
      return left === right ? compareText(a.toLowerCase(), b.toLowerCase()) : 0; // 0 for NaN
    });
    // Add in printed order: floating-point sums depend on it.
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours;
      const padding = " ".repeat(Math.max(0, 12 - [...name].length)); // padEnd() counts UTF-16 units
      out.push(`  ${name}${padding} ${fixed1(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${fixed1(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Like Python: invalid UTF-8 is an error, and a BOM stays part of its line.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
