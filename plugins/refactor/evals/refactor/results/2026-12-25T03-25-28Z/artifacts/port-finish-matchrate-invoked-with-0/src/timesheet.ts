import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// Exports contain form feeds and bare CRs, and both end a line.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\p{Zl}\p{Zp}]/u;

// Unlike String.prototype.trim, this keeps a byte order mark. The first line of an export that
// starts with one therefore never parses, and counts as skipped.
const OUTER_SPACE = /^[\t-\r\x1c-\x1f\x85\p{Z}]+|[\t-\r\x1c-\x1f\x85\p{Z}]+$/gu;

const CALENDAR_DATE = /^(\d{4})(-?)(\d\d)\2(\d\d)$/;
const WEEK_DATE = /^(\d{4})(-?)W(\d\d)(?:\2([1-7]))?$/;
const DECIMAL = /^[+-]?(?:\d+(?:_\d+)*\.?(?:\d+(?:_\d+)*)?|\.\d+(?:_\d+)*)(?:e[+-]?\d+(?:_\d+)*)?$/i;
const NON_FINITE = /^([+-]?)(?:(inf|infinity)|nan)$/i;

function trim(text: string): string {
  return text.replace(OUTER_SPACE, "");
}

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of text.split(LINE_BREAK)) {
    const content = trim(line);
    if (content === "" || content.startsWith("#")) continue;
    const fields = line.split(",").map(trim);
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

// Accepts the ISO 8601 forms 2026-01-05, 20260105, 2026-W02-1, 2026W021, 2026-W02, and 2026W02.
function parseDay(field: string): Date | undefined {
  // A compact date padded to ten bytes, such as 2026010509 with an hour, counts as its first eight.
  const padded = Buffer.byteLength(field) === 10 && field[4] !== "-";
  const text = padded ? field.slice(0, 8) : field;
  const calendar = CALENDAR_DATE.exec(text);
  if (calendar) {
    const iso = `${calendar[1]}-${calendar[3]}-${calendar[4]}`;
    const day = new Date(`${iso}T00:00:00Z`);
    // Date rolls an impossible day such as February 30 into the next month.
    const exists = !Number.isNaN(day.getTime()) && day.toISOString().startsWith(iso);
    return exists && calendar[1] !== "0000" ? day : undefined;
  }
  const weekDate = WEEK_DATE.exec(text);
  if (weekDate && weekDate[1] !== "0000") {
    const week = Number(weekDate[3]);
    // January 4 is always in week 1.
    const january4 = new Date(`${weekDate[1]}-01-04T00:00:00Z`);
    const monday = addDays(january4, 1 - isoWeekday(january4) + (week - 1) * 7);
    const day = addDays(monday, Number(weekDate[4] ?? 1) - 1);
    return weekOf(monday) === week && day.getUTCFullYear() <= 9999 ? day : undefined;
  }
  return undefined;
}

// Number() reads "" as 0 and accepts hex. It also rejects the full-width digits found in exports.
function parseHours(text: string): number | undefined {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  if (DECIMAL.test(ascii)) return Number(ascii.replaceAll("_", ""));
  const nonFinite = NON_FINITE.exec(ascii);
  if (!nonFinite) return undefined;
  if (!nonFinite[2]) return Number.NaN;
  return nonFinite[1] === "-" ? -Infinity : Infinity;
}

// Unicode assigns decimal digits in unbroken runs of ten that start at zero.
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/^\p{Nd}$/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

function addDays(day: Date, days: number): Date {
  return new Date(day.getTime() + days * DAY_MS);
}

function isoWeekday(day: Date): number {
  return day.getUTCDay() || 7;
}

// ISO 8601: a week belongs to the year that contains its Thursday.
function weekOf(day: Date): number {
  const thursday = addDays(day, 4 - isoWeekday(day));
  const start = new Date(thursday);
  start.setUTCMonth(0, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / DAY_MS / 7) + 1;
}

// A word is a run of cased letters, so "data-eng" becomes "Data-Eng" and "o'brien" becomes "O'Brien".
function titleCase(text: string): string {
  return text.replace(/\p{Cased}+/gu, (word, offset: number) => {
    const first = String.fromCodePoint(word.codePointAt(0)!);
    // Lowercase in context, because the form of a sigma depends on the text around it.
    const lower = text.slice(offset).toLowerCase().slice(0, word.toLowerCase().length);
    return titleLetter(first) + lower.slice(first.toLowerCase().length);
  });
}

function titleLetter(letter: string): string {
  // Georgian has capitals for all-caps text only.
  if (/[ა-ჿ]/.test(letter)) return letter;
  // One letter can uppercase to several, as in "ß" to "SS".
  const [head, ...rest] = letter.toUpperCase();
  return head + rest.join("").toLowerCase();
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

// The default sort compares UTF-16 units, which puts emoji before full-width letters.
function byCodePoint(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

// Rounds exact ties to the even digit, so 8.25 gives 8.2. toFixed gives 8.3.
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  const sign = value < 0 ? "-" : "";
  const size = Math.abs(value);
  if (size === Infinity) return `${sign}inf`;
  // toFixed switches to exponent notation here.
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`;
  // Only .25 and .75 are exact ties, and toFixed already rounds .75 to the even .8.
  if (size % 1 === 0.25) return `${sign}${Math.floor(size)}.2`;
  return sign + size.toFixed(1);
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = [...weeks.get(week)!].sort(
      ([a, { hours: aHours }], [b, { hours: bHours }]) =>
        bHours - aHours || byCodePoint(a.toLowerCase(), b.toLowerCase()),
    );
    for (const [person, { hours, projects }] of people) {
      // Adding in printed order matters, because float addition is not associative.
      total += hours;
      // padEnd counts UTF-16 units, which would misalign a name containing emoji.
      const name = person + " ".repeat(Math.max(0, 12 - [...person].length));
      const projectList = [...projects].sort(byCodePoint).join(", ");
      out.push(`  ${name} ${oneDecimal(hours).padStart(5)}  ${projectList}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 so a corrupt export is never reported with replacement characters.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
