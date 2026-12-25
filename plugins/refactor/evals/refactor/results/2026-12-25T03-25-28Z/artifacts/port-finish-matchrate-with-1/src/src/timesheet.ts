import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// Unlike trim(), this keeps a byte order mark and strips U+001C-U+001F and U+0085.
const EDGE_SPACE = /^(?:[^\S\u{feff}]|[\x1c-\x1f\x85])+|(?:[^\S\u{feff}]|[\x1c-\x1f\x85])+$/gu;
// Exports separate lines with form feeds and other breaks, not only newlines.
const LINE_BREAK = /\r\n|[\n-\r\x1c-\x1e\x85\u{2028}\u{2029}]/u;

function strip(text: string): string {
  return text.replace(EDGE_SPACE, "");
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

/** Accepts YYYY-MM-DD, YYYYMMDD, YYYY-Www[-D] and YYYYWww[D]; null for anything else or a day that does not exist. */
function parseDay(text: string): Date | null {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const [year, month, date] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const day = utcDay(year, month - 1, date);
    return year > 0 && day.getUTCMonth() === month - 1 && day.getUTCDate() === date ? day : null;
  }
  const iso = /^(\d{4})(-?)W(\d\d)(?:\2(\d))?$/.exec(text);
  if (iso) {
    const [year, week, weekday] = [iso[1], iso[3], iso[4] ?? "1"].map(Number);
    if (year < 1 || week < 1 || weekday < 1 || weekday > 7) return null;
    // January 4 is always in week 1.
    const jan4 = utcDay(year, 0, 4);
    const day = new Date(jan4.getTime() + ((week - 1) * 7 + weekday - isoWeekday(jan4)) * DAY_MS);
    return weekOf(day) === week && day.getUTCFullYear() <= 9999 ? day : null;
  }
  return null;
}

/** Date.UTC maps years 0-99 to 1900-1999; setUTCFullYear does not. */
function utcDay(year: number, month: number, date: number): Date {
  const day = new Date(0);
  day.setUTCFullYear(year, month, date);
  return day;
}

/** Accepts decimal digits of any script, `_` between digits, inf and nan; null for anything else. */
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  const named = /^([+-]?)(?:(inf(?:inity)?)|nan)$/i.exec(ascii);
  if (named) return named[2] ? (named[1] === "-" ? -Infinity : Infinity) : NaN;
  if (!/^[+-]?(?:\d+(?:_\d+)*(?:\.(?:\d+(?:_\d+)*)?)?|\.\d+(?:_\d+)*)(?:e[+-]?\d+(?:_\d+)*)?$/i.test(ascii)) {
    return null;
  }
  return Number(ascii.replaceAll("_", ""));
}

/** Unicode assigns decimal digits in contiguous runs of ten, so the offset into the run gives the value. */
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

function isoWeekday(day: Date): number {
  return day.getUTCDay() || 7;
}

/** ISO 8601 week number: the week belongs to the year that contains its Thursday. */
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (4 - isoWeekday(day)) * DAY_MS);
  const yearStart = utcDay(thursday.getUTCFullYear(), 0, 1);
  return Math.floor((thursday.getTime() - yearStart.getTime()) / (7 * DAY_MS)) + 1;
}

const FINAL_SIGMA =
  /(?<=[\p{Cased}--\p{Case_Ignorable}]\p{Case_Ignorable}*)\u{3a3}(?!\p{Case_Ignorable}*[\p{Cased}--\p{Case_Ignorable}])/gv;

/** Capitalizes every run of letters, so "o'brien" becomes "O'Brien" and "data-eng" becomes "Data-Eng". */
function titleCase(text: string): string {
  return text
    .replace(FINAL_SIGMA, "\u{3c2}")
    .replace(/(\p{Cased})(\p{Cased}*)/gu, (_, first: string, rest: string) => titleChar(first) + lower(rest));
}

/** Lowercases one character at a time; titleCase has already settled which sigmas are final. */
function lower(text: string): string {
  return Array.from(text, (char) => char.toLowerCase()).join("");
}

const TITLE_FORMS = new Map([
  ["Ǆ", "ǅ"], ["ǅ", "ǅ"], ["ǆ", "ǅ"],
  ["Ǉ", "ǈ"], ["ǈ", "ǈ"], ["ǉ", "ǈ"],
  ["Ǌ", "ǋ"], ["ǋ", "ǋ"], ["ǌ", "ǋ"],
  ["Ǳ", "ǲ"], ["ǲ", "ǲ"], ["ǳ", "ǲ"],
  ["ŉ", "ʼN"],
]);
const IOTA_SUBSCRIPT = "\u{345}";

/** Unicode titlecase, which JS lacks; it differs from uppercase for digraphs, Georgian, and Greek iota subscripts. */
function titleChar(char: string): string {
  const special = TITLE_FORMS.get(char);
  if (special !== undefined) return special;
  if (/[\u{10d0}-\u{10ff}]/u.test(char)) return char;
  const decomposed = char.normalize("NFD");
  if (decomposed.length > 1 && decomposed.endsWith(IOTA_SUBSCRIPT)) {
    return (decomposed.slice(0, -1).toUpperCase() + IOTA_SUBSCRIPT).normalize("NFC");
  }
  const [first, ...rest] = char.toUpperCase();
  return first + lower(rest.join(""));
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

/** Orders by code point; the default JS order compares UTF-16 units and misplaces emoji. */
function compareText(a: string, b: string): number {
  const left = Array.from(a);
  const right = Array.from(b);
  const shared = Math.min(left.length, right.length);
  for (let i = 0; i < shared; i++) {
    if (left[i] !== right[i]) return left[i].codePointAt(0)! - right[i].codePointAt(0)!;
  }
  return left.length - right.length;
}

/** One decimal, with exact ties going to the even digit: 0.25 prints 0.2, where toFixed prints 0.3. */
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value < 0 ? "-inf" : "inf";
  const size = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  // toFixed switches to exponents here.
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`;
  // The only exact ties are .25 and .75, and toFixed already rounds .75 to the even .8.
  if (size % 1 === 0.25) return `${sign}${Math.trunc(size)}.2`;
  return value.toFixed(1);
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
      total += hours;
      // padEnd counts an emoji as two characters.
      const padding = " ".repeat(Math.max(0, 12 - Array.from(name).length));
      const listed = [...projects].sort(compareText).join(", ");
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${listed}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Invalid UTF-8 must fail the run rather than reach finance as replacement characters.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const { entries, skipped } = parse(decoder.decode(readFileSync(process.argv[2] ?? 0)));
  process.stdout.write(render(summarize(entries), skipped));
}
