import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// The rules below reproduce Python's str and float behavior, which the summary has always had.
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c-\\x1e\\x85\\u2028\\u2029]");
// Unlike String.prototype.trim, includes \x1c-\x1f and \x85 and excludes the byte order mark.
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const LEADING_SPACE = new RegExp(`^${SPACE}+`);
const SURROUNDING_SPACE = new RegExp(`^${SPACE}+|(?<!${SPACE})${SPACE}+$`, "g");

function strip(text: string): string {
  return text.replace(SURROUNDING_SPACE, "");
}

const DAY_MS = 86_400_000;

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC would read years 0-99 as 1900-1999
  return date;
}

function weekOf(day: Date): number {
  // ISO 8601: a week belongs to the year that holds its Thursday.
  const thursday = new Date(day.getTime() + (3 - ((day.getUTCDay() + 6) % 7)) * DAY_MS);
  const start = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / DAY_MS / 7) + 1;
}

/** The forms `date.fromisoformat` accepts: calendar and week dates, with or without dashes. */
function parseDate(text: string): Date | undefined {
  const calendar = /^([0-9]{4})(-?)([0-9]{2})\2([0-9]{2})$/.exec(text);
  if (calendar) {
    const [year, month, day] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const date = utcDate(year, month, day);
    return year >= 1 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : undefined;
  }
  const byWeek = /^([0-9]{4})(-?)W([0-9]{2})(?:\2([0-9]))?$/.exec(text);
  if (!byWeek) return undefined;
  const year = Number(byWeek[1]);
  const week = Number(byWeek[3]);
  const weekday = Number(byWeek[4] ?? 1);
  if (year < 1 || week < 1 || weekday < 1 || weekday > 7) return undefined;
  const january4 = utcDate(year, 1, 4); // always in week 1
  const monday = january4.getTime() - ((january4.getUTCDay() + 6) % 7) * DAY_MS;
  const date = new Date(monday + ((week - 1) * 7 + weekday - 1) * DAY_MS);
  return weekOf(date) === week && date.getUTCFullYear() <= 9999 ? date : undefined;
}

function digitValue(digit: string): string {
  // Unicode assigns decimal digits in contiguous runs of 0-9.
  const code = digit.codePointAt(0)!;
  let first = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(first - 1))) first--;
  return String((code - first) % 10);
}

const DIGITS = "\\d+(?:_\\d+)*";
const DECIMAL = new RegExp(`^[+-]?(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?$`, "i");

/** The strings `float` accepts, including `nan`, `inf`, `1_000`, and non-ASCII digits. */
function parseHours(text: string): number | undefined {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  if (DECIMAL.test(ascii)) return Number(ascii.replaceAll("_", ""));
  const special = /^([+-]?)(inf|infinity|nan)$/i.exec(ascii);
  if (!special) return undefined;
  if (special[2].toLowerCase() === "nan") return NaN;
  return special[1] === "-" ? -Infinity : Infinity;
}

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of text.split(LINE_BREAK)) {
    if (strip(line) === "" || line.replace(LEADING_SPACE, "").startsWith("#")) continue;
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

function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  // The DŽ, LJ, NJ, and DZ digraphs have a titlecase form distinct from uppercase.
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(0x1c5 + Math.floor((code - 0x1c4) / 3) * 3);
  if (code >= 0x1f1 && code <= 0x1f3) return "ǲ";
  // Georgian has uppercase letters but no titlecase mapping to them.
  if ((code >= 0x10d0 && code <= 0x10fa) || (code >= 0x10fd && code <= 0x10ff)) return char;
  // Greek letters with iota subscript titlecase to a single precomposed letter.
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCodePoint(code | 8);
  if (code === 0x1fb3 || code === 0x1fc3 || code === 0x1ff3) return String.fromCodePoint(code + 9);
  if (code === 0x1fbc || code === 0x1fcc || code === 0x1ffc) return char;
  const upper = char.toUpperCase();
  if (upper.startsWith("ʼ")) return upper; // ŉ keeps its capital N
  const [first, ...rest] = upper; // ß and ligatures expand to several letters
  return first + rest.join("").toLowerCase().replace("ι", "ͅ");
}

// A capital sigma ends a word when a cased letter precedes it and none follows, looking past
// case-ignorable characters. Some characters are both, and count only as ignorable.
const CASED = "(?!\\p{Case_Ignorable})\\p{Cased}";
const FINAL_SIGMA = new RegExp(`(?<=${CASED}\\p{Case_Ignorable}*)Σ(?!\\p{Case_Ignorable}*${CASED})`, "uy");

function titleCase(text: string): string {
  let result = "";
  let index = 0;
  let afterCased = false;
  for (const char of text) {
    FINAL_SIGMA.lastIndex = index;
    if (!afterCased) result += titleChar(char);
    else result += FINAL_SIGMA.test(text) ? "ς" : char.toLowerCase();
    afterCased = /\p{Cased}/u.test(char);
    index += char.length;
  }
  return result;
}

/** Orders by code point, where the default sort orders by UTF-16 code unit. */
function compareText(a: string, b: string): number {
  const left = Array.from(a, (c) => c.codePointAt(0)!);
  const right = Array.from(b, (c) => c.codePointAt(0)!);
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    if (left[i] !== right[i]) return left[i] - right[i];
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

/** Python's `.1f`: ties round to even, and negative zero keeps its sign. */
function formatHours(value: number): string {
  if (Number.isNaN(value)) return "nan";
  const sign = value < 0 || Object.is(value, -0) ? "-" : "";
  const size = Math.abs(value);
  if (size === Infinity) return `${sign}inf`;
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`;
  // x.25 is the only tie that toFixed rounds differently; x.75 rounds to even either way.
  return sign + (size % 1 === 0.25 ? `${Math.floor(size)}.2` : size.toFixed(1));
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
      total += hours; // summed in printed order, since float addition depends on order
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${name}${padding} ${formatHours(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Invalid UTF-8 must fail the run, and a byte order mark stays part of the first line.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
