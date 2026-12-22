import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// Python's str.splitlines() boundaries. The exports contain line separators, form feeds and bare CRs.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u{2028}\u{2029}]/u;

// Python's str.strip() whitespace. Unlike trim(), it leaves a byte order mark in place.
const OUTER_SPACE = /^(?:(?!\u{FEFF})[\s\x1c-\x1f\x85])+|(?:(?!\u{FEFF})[\s\x1c-\x1f\x85])+$/gu;

function strip(text: string): string {
  return text.replace(OUTER_SPACE, "");
}

/** Monday is 1 and Sunday is 7. */
function isoWeekday(day: Date): number {
  return day.getUTCDay() || 7;
}

/** ISO 8601 week number: a week belongs to the year that contains its Thursday. */
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (4 - isoWeekday(day)) * DAY_MS);
  const januaryFirst = new Date(thursday);
  januaryFirst.setUTCMonth(0, 1);
  return Math.floor((thursday.getTime() - januaryFirst.getTime()) / (7 * DAY_MS)) + 1;
}

/** Parses the ISO 8601 dates that Python's date.fromisoformat() accepts, or returns null. */
function parseDay(text: string): Date | null {
  const day = new Date(0);
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const [year, month, date] = [calendar[1], calendar[3], calendar[4]].map(Number);
    day.setUTCFullYear(year, month - 1, date);
    // An impossible date such as February 30 rolls over instead of failing.
    return year > 0 && day.getUTCMonth() === month - 1 && day.getUTCDate() === date ? day : null;
  }
  const weekly = /^(\d{4})(-?)W(\d\d)(?:\2([1-7]))?$/.exec(text);
  if (!weekly) return null;
  const [year, week, weekday] = [weekly[1], weekly[3], weekly[4] ?? 1].map(Number);
  // January 4 is always in week 1.
  day.setUTCFullYear(year, 0, 4);
  day.setUTCDate(4 - isoWeekday(day) + (week - 1) * 7 + weekday);
  return year > 0 && day.getUTCFullYear() <= 9999 && weekOf(day) === week ? day : null;
}

const DIGITS = String.raw`\d+(?:_\d+)*`;
const FLOAT = new RegExp(`^[+-]?(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?$`, "i");

/** Parses the numbers that Python's float() accepts, or returns null. */
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, asciiDigit);
  if (FLOAT.test(ascii)) return Number(ascii.replaceAll("_", ""));
  if (/^[+-]?nan$/i.test(ascii)) return NaN;
  if (/^[+-]?inf(?:inity)?$/i.test(ascii)) return ascii.startsWith("-") ? -Infinity : Infinity;
  return null;
}

/** Unicode lays out each script's decimal digits consecutively from zero, so a digit's offset is its value. */
function asciiDigit(digit: string): string {
  const code = digit.codePointAt(0)!;
  let zero = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
  return String((code - zero) % 10);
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
    if (day === null || hours === null) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

/** Python's str.title(): capitalizes after any uncased character, so "ml-ops" becomes "Ml-Ops". */
function titleCase(text: string): string {
  return text.replace(/\p{Cased}+/gu, (run) => {
    const [first, ...rest] = run;
    return titleCharacter(first) + rest.join("").toLowerCase();
  });
}

function titleCharacter(character: string): string {
  // Georgian letters have an uppercase form, but titlecase to themselves.
  if (/[\u{10D0}-\u{10FF}]/u.test(character)) return character;
  // A ligature or sharp s uppercases to several letters, and only the first stays uppercase.
  const [first, ...rest] = character.toUpperCase();
  return first + rest.join("").toLowerCase();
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

/** Orders by code point. The default sort orders by UTF-16 unit, which puts emoji before full-width letters. */
function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < left.length && i < right.length; i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

/** Most hours first, then by name ignoring case. Names that differ only by case keep their input order. */
function comparePeople([nameA, a]: [string, Slot], [nameB, b]: [string, Slot]): number {
  if (a.hours > b.hours) return -1;
  if (a.hours < b.hours) return 1;
  return a.hours === b.hours ? compareText(nameA.toLowerCase(), nameB.toLowerCase()) : 0;
}

/** Formats to one decimal as Python does, with exact ties rounding to the even digit. */
function formatHours(hours: number): string {
  if (Number.isNaN(hours)) return "nan";
  if (!Number.isFinite(hours)) return hours > 0 ? "inf" : "-inf";
  // toFixed() switches to exponent notation here, where every double is an integer.
  if (Math.abs(hours) >= 1e21) return `${BigInt(hours)}.0`;
  // toFixed() rounds ties away from zero. The only exact ties are .25 and .75, and only .25 should round toward zero.
  return Math.abs(hours % 1) === 0.25 ? hours.toFixed(2).slice(0, -1) : hours.toFixed(1);
}

/** Pads by code point, where padEnd() would count an emoji twice. */
function padName(name: string): string {
  return name + " ".repeat(Math.max(0, 12 - [...name].length));
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    for (const [name, { hours, projects }] of [...weeks.get(week)!].sort(comparePeople)) {
      // Floating-point addition depends on order, so the total adds up hours in the order printed.
      total += hours;
      out.push(`  ${padName(name)} ${formatHours(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Invalid UTF-8 must fail the job, not send a report with corrupted names.
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
