import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// The helpers below follow Python's rules so that output matches the script this replaced.

// str.splitlines() boundaries.
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c-\\x1e\\x85\\u2028\\u2029]");
// str.isspace(). Unlike String.prototype.trim, this keeps U+FEFF and strips U+001C-001F and U+0085.
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const LEADING_SPACE = new RegExp(`^${SPACE}+`);
const TRAILING_SPACE = new RegExp(`(?<!${SPACE})${SPACE}+$`);

const strip = (text: string): string => text.replace(LEADING_SPACE, "").replace(TRAILING_SPACE, "");

// float(): digits from any script, "_" between digits, "inf", "infinity" and "nan". No hex, no empty string.
const DIGITS = "\\p{Nd}+(?:_\\p{Nd}+)*";
const FLOAT = new RegExp(
  `^[+-]?(?:(?:(?:${DIGITS})(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:[eE][+-]?${DIGITS})?|[iI][nN][fF](?:[iI][nN][iI][tT][yY])?|[nN][aA][nN])$`,
  "u",
);
const DECIMAL_DIGIT = /\p{Nd}/u;

// Unicode encodes each script's decimal digits as a contiguous run of 0-9.
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (DECIMAL_DIGIT.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

function parseHours(text: string): number | null {
  if (!FLOAT.test(text)) return null;
  const ascii = text.replaceAll("_", "").replace(/\p{Nd}/gu, digitValue).toLowerCase();
  if (ascii.endsWith("nan")) return NaN;
  if (ascii.endsWith("inf") || ascii.endsWith("infinity")) return ascii.startsWith("-") ? -Infinity : Infinity;
  return Number(ascii);
}

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC would read years 0-99 as 1900-1999
  return date;
}

const isoWeekday = (day: Date): number => day.getUTCDay() || 7;

// ISO 8601: a week belongs to the year that holds its Thursday.
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime());
  thursday.setUTCDate(day.getUTCDate() + 4 - isoWeekday(day));
  const start = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / (7 * 86_400_000)) + 1;
}

// date.fromisoformat(): YYYY-MM-DD, YYYYMMDD, YYYY-Www[-D] and YYYYWww[D], rejecting impossible dates.
function parseDay(text: string): Date | null {
  const calendar = /^([0-9]{4})(-?)([0-9]{2})\2([0-9]{2})$/.exec(text);
  if (calendar) {
    const [year, month, dayOfMonth] = [Number(calendar[1]), Number(calendar[3]), Number(calendar[4])];
    const day = utcDate(year, month, dayOfMonth);
    const exists = day.getUTCMonth() === month - 1 && day.getUTCDate() === dayOfMonth;
    return year >= 1 && exists ? day : null;
  }
  const weekDate = /^([0-9]{4})(-?)W([0-9]{2})(?:\2([0-9]))?$/.exec(text);
  if (!weekDate) return null;
  const [year, week, weekday] = [Number(weekDate[1]), Number(weekDate[3]), Number(weekDate[4] ?? 1)];
  if (year < 1 || week < 1 || weekday < 1 || weekday > 7) return null;
  const jan4 = utcDate(year, 1, 4);
  const day = utcDate(year, 1, 4 - (isoWeekday(jan4) - 1) + (week - 1) * 7 + (weekday - 1));
  // A week 53 that the year does not have lands in week 1 of the next year.
  return weekOf(day) === week && day.getUTCFullYear() <= 9999 ? day : null;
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

const CASED = /\p{Cased}/u;
// A capital sigma ends a word if, skipping case-ignorable characters, a cased one precedes it and none follows.
const FINAL_SIGMA =
  /(?<=(?!\p{Case_Ignorable})\p{Cased}\p{Case_Ignorable}*)Σ(?!\p{Case_Ignorable}*(?!\p{Case_Ignorable})\p{Cased})/uy;

function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  // The digraphs U+01C4-01CC and U+01F1-01F3 have a title-case form that differs from upper case.
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(0x1c5 + Math.floor((code - 0x1c4) / 3) * 3);
  if (code >= 0x1f1 && code <= 0x1f3) return String.fromCodePoint(0x1f2);
  // Georgian Mkhedruli has upper-case forms but is its own title case.
  if (code >= 0x10d0 && code <= 0x10ff) return char;
  // Greek with iota subscript title-cases to one precomposed letter, not to two letters.
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCodePoint(code | 8);
  if (code === 0x1fb3 || code === 0x1fc3 || code === 0x1ff3) return String.fromCodePoint(code + 9);
  if (code === 0x1fbc || code === 0x1fcc || code === 0x1ffc) return char;
  // Some letters upper-case to several: only the first cased one stays upper (U+00DF becomes "Ss", not "SS"),
  // and a trailing capital iota goes back to the combining form.
  const upper = char.toUpperCase();
  const head = upper.search(CASED) + 1;
  const tail = upper.slice(head);
  const iota = String.fromCodePoint(0x399);
  if (head > 0 && tail.endsWith(iota)) {
    return upper.slice(0, head) + tail.slice(0, -1).toLowerCase() + String.fromCodePoint(0x345);
  }
  return upper.slice(0, head) + tail.toLowerCase();
}

// str.title(): a new word starts after any uncased character, so "data-eng" becomes "Data-Eng".
function titleCase(text: string): string {
  let out = "";
  let index = 0;
  let afterCased = false;
  for (const char of text) {
    if (!afterCased) out += titleChar(char);
    else {
      FINAL_SIGMA.lastIndex = index;
      out += FINAL_SIGMA.test(text) ? String.fromCodePoint(0x3c2) : char.toLowerCase();
    }
    afterCased = CASED.test(char);
    index += char.length;
  }
  return out;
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

// Python orders strings by code point; localeCompare and the default sort() do not.
function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

// Python's "{:.1f}" sends an exact tie to the even digit (2.25 is "2.2"); toFixed sends it up.
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  const sign = value < 0 || Object.is(value, -0) ? "-" : "";
  const size = Math.abs(value);
  if (size === Infinity) return `${sign}inf`;
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`; // toFixed would switch to exponent notation
  // Only odd multiples of 0.25 sit exactly halfway between two one-decimal numbers.
  if ((size * 4) % 2 === 1) {
    let tenths = (BigInt(size * 4) * 5n) / 2n; // rounded down
    tenths += tenths % 2n;
    return `${sign}${tenths / 10n}.${tenths % 10n}`;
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
      const [first, second] = [people.get(a)!.hours, people.get(b)!.hours];
      if (first !== second) return first > second ? -1 : first < second ? 1 : 0;
      return compareText(a.toLowerCase(), b.toLowerCase());
    });
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // added in printed order, because float addition depends on order
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 and keep a leading BOM, as Python's "utf-8" codec does.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
