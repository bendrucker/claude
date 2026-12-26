import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// The line breaks and whitespace Python's splitlines() and strip() recognize. Unlike trim(), they
// leave a byte order mark in place, so a first line that starts with one counts as skipped.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\p{Zl}\p{Zp}]/u;
const OUTER_SPACE = /^[[\s\x1c-\x1f\x85]--\u{feff}]+|[[\s\x1c-\x1f\x85]--\u{feff}]+$/gv;

function strip(text: string): string {
  return text.replace(OUTER_SPACE, "");
}

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const rawLine of text.split(LINE_BREAK)) {
    const line = strip(rawLine);
    if (line === "" || line.startsWith("#")) continue;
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

// Accepts what date.fromisoformat() does: 2026-01-05, 20260105, 2026-W02-1, 2026W021, and a week
// without a day. It ignores two characters after an undashed date, so this does too.
function parseDay(text: string): Date | undefined {
  const calendar = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text) ?? /^(\d{4})(\d\d)(\d\d)(?:[ -~]{2})?$/.exec(text);
  if (calendar) {
    const iso = calendar.slice(1, 4).join("-");
    const day = new Date(`${iso}T00:00:00Z`);
    // Date can roll 2026-02-29 over to March 1 instead of rejecting it.
    const exists = !Number.isNaN(day.getTime()) && day.toISOString().startsWith(iso);
    return exists && calendar[1] !== "0000" ? day : undefined;
  }
  const weekly = /^(\d{4})-W(\d\d)(?:-([1-7]))?$/.exec(text) ?? /^(\d{4})W(\d\d)(?:([1-7])(?:[ -~]{2})?)?$/.exec(text);
  if (!weekly || weekly[1] === "0000") return undefined;
  const [, year, week, weekday = "1"] = weekly;
  const january4 = new Date(`${year}-01-04T00:00:00Z`);
  const firstMonday = january4.getTime() - (isoWeekday(january4) - 1) * DAY_MS;
  const day = new Date(firstMonday + ((Number(week) - 1) * 7 + Number(weekday) - 1) * DAY_MS);
  return weekOf(day) === Number(week) && day.getUTCFullYear() <= 9999 ? day : undefined;
}

// Accepts what float() does, which differs from Number() on "", "0x10", "1_000", "inf", "nan", and
// non-ASCII digits such as "７.５".
function parseHours(text: string): number | undefined {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  const special = /^([+-]?)(?:(inf(?:inity)?)|nan)$/i.exec(ascii);
  if (special) return special[2] ? Number(`${special[1]}Infinity`) : NaN;
  if (!/^[+-]?(?:\d+(?:_\d+)*(?:\.(?:\d+(?:_\d+)*)?)?|\.\d+(?:_\d+)*)(?:e[+-]?\d+(?:_\d+)*)?$/i.test(ascii)) {
    return undefined;
  }
  return Number(ascii.replaceAll("_", ""));
}

// Unicode assigns decimal digits in contiguous runs of ten, zero first.
function digitValue(digit: string): string {
  const codePoint = digit.codePointAt(0)!;
  let runLength = 0;
  while (/\p{Nd}/u.test(String.fromCodePoint(codePoint - runLength - 1))) runLength++;
  return String(runLength % 10);
}

function isoWeekday(day: Date): number {
  return day.getUTCDay() || 7;
}

/** ISO 8601 week number: the week belongs to the year that contains its Thursday. */
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (4 - isoWeekday(day)) * DAY_MS);
  const newYear = new Date(thursday);
  newYear.setUTCMonth(0, 1);
  return Math.floor((thursday.getTime() - newYear.getTime()) / DAY_MS / 7) + 1;
}

// Capitalizes after anything that is not a letter, as str.title() does: "o'brien" is "O'Brien".
function titleCase(text: string): string {
  return text
    .replace(/(?<=\p{Cased})Σ(?!\p{Case_Ignorable}*\p{Cased})/gu, "ς")
    .replace(/(\p{Cased})(\p{Cased}*)/gu, (_, first: string, rest: string) => titleLetter(first) + lower(rest));
}

const TITLE_DIGRAPHS: Record<string, string> = { Ǆ: "ǅ", Ǉ: "ǈ", Ǌ: "ǋ", Ǳ: "ǲ" };

function titleLetter(letter: string): string {
  // Modern Georgian has capitals for all-caps text only.
  if (/[ა-ჿ]/.test(letter)) return letter;
  const [first, ...rest] = letter.toUpperCase();
  return (TITLE_DIGRAPHS[first] ?? first) + lower(rest.join(""));
}

// Letter by letter, so that a trailing sigma keeps the form titleCase() chose from the full text.
function lower(text: string): string {
  return Array.from(text, (letter) => letter.toLowerCase()).join("");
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

// sort() and < compare UTF-16 units, which puts emoji before characters such as "Ｑ".
function compareCodePoints(a: string, b: string): number {
  const left = Array.from(a, (char) => char.codePointAt(0)!);
  const right = Array.from(b, (char) => char.codePointAt(0)!);
  const differs = left.findIndex((codePoint, i) => codePoint !== right[i]);
  if (differs === -1) return left.length - right.length;
  return differs < right.length ? left[differs] - right[differs] : 1;
}

function padEnd(text: string, width: number): string {
  return text + " ".repeat(Math.max(0, width - Array.from(text).length));
}

// One decimal, with exact ties going to the even digit: 8.25 is "8.2". toFixed() gives "8.3", and
// switches to exponent notation at 1e21. A tie that a double holds exactly ends in .25 or .75, and
// toFixed() already rounds .75 to the even digit.
function formatHours(hours: number): string {
  if (Number.isNaN(hours)) return "nan";
  const sign = hours < 0 ? "-" : "";
  const size = Math.abs(hours);
  if (size === Infinity) return `${sign}inf`;
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`;
  return sign + (size % 1 === 0.25 ? `${Math.trunc(size)}.2` : size.toFixed(1));
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort(
      (a, b) =>
        people.get(b)!.hours - people.get(a)!.hours || compareCodePoints(a.toLowerCase(), b.toLowerCase()),
    );
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      // Added in printed order, because floating-point sums depend on the order.
      total += hours;
      const projectList = [...projects].sort(compareCodePoints).join(", ");
      out.push(`  ${padEnd(name, 12)} ${formatHours(hours).padStart(5)}  ${projectList}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Stop on invalid UTF-8 rather than mail finance a report with replacement characters in it.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const { entries, skipped } = parse(decoder.decode(readFileSync(process.argv[2] ?? 0)));
  process.stdout.write(render(summarize(entries), skipped));
}
