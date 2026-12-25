import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\p{Zl}\p{Zp}]/u;
// Unlike trim(), this keeps a byte order mark and strips the \x1c-\x1f and \x85 controls.
const OUTER_SPACE = /^[\t-\r\x1c-\x1f\x85\p{Z}]+|[\t-\r\x1c-\x1f\x85\p{Z}]+$/gu;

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
    if (day === null || hours === null) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

/** Reads an ISO calendar date (2026-01-05, 20260105) or week date (2026-W02-1, 2026W021, 2026-W02). */
function parseDay(text: string): Date | null {
  // A compact date may carry two more bytes, such as an hour (2026010508). The Python version ignored them.
  const compact = /^\d{4}(?:\d{4}|W\d{3})/.exec(text)?.[0];
  if (compact && Buffer.byteLength(text) === compact.length + 2) text = compact;

  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const [, year, , month, dayOfMonth] = calendar;
    const iso = `${year}-${month}-${dayOfMonth}`;
    const day = new Date(`${iso}T00:00:00Z`);
    // Date rolls 2026-02-29 over to March 1, so check that the day survived.
    if (year === "0000" || Number.isNaN(day.getTime()) || !day.toISOString().startsWith(iso)) return null;
    return day;
  }
  const weekDate = /^(\d{4})(-?)W(\d\d)(?:\2([1-7]))?$/.exec(text);
  if (weekDate) {
    const [, year, , week, weekday = "1"] = weekDate;
    if (year === "0000" || week === "00") return null;
    // January 4 is always in week 1.
    const january4 = new Date(`${year}-01-04T00:00:00Z`);
    const monday = january4.getTime() - mondayOffset(january4) * DAY_MS;
    const thursday = new Date(monday + ((Number(week) - 1) * 7 + 3) * DAY_MS);
    if (thursday.getUTCFullYear() !== Number(year)) return null;
    const day = new Date(thursday.getTime() + (Number(weekday) - 4) * DAY_MS);
    return day.getUTCFullYear() > 9999 ? null : day;
  }
  return null;
}

const DECIMAL = /^[+-]?(?:\d+(?:_\d+)*\.?(?:\d+(?:_\d+)*)?|\.\d+(?:_\d+)*)(?:e[+-]?\d+(?:_\d+)*)?$/i;

/** Reads a decimal number in any script's digits. Blank and hexadecimal text, which Number() accepts, is invalid. */
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  if (DECIMAL.test(ascii)) return Number(ascii.replaceAll("_", ""));
  if (/^[+-]?nan$/i.test(ascii)) return NaN;
  if (/^[+-]?inf(?:inity)?$/i.test(ascii)) return ascii.startsWith("-") ? -Infinity : Infinity;
  return null;
}

/** Unicode assigns decimal digits in runs of ten, so a digit's value is its distance into its run. */
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

function mondayOffset(day: Date): number {
  return (day.getUTCDay() + 6) % 7;
}

/** ISO 8601 week number: weeks start on Monday and belong to the year that holds their Thursday. */
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (3 - mondayOffset(day)) * DAY_MS);
  const january1 = new Date(thursday);
  january1.setUTCMonth(0, 1);
  return Math.floor((thursday.getTime() - january1.getTime()) / DAY_MS / 7) + 1;
}

/** Capitalizes every run of letters, so "o'brien data-eng" becomes "O'Brien Data-Eng". */
function titleCase(text: string): string {
  const lower = text.toLowerCase();
  return text.replace(/\p{Cased}+/gu, (run: string, offset: number) => {
    const [first] = run;
    // Slice the lowercased whole, because the form of a Greek sigma depends on its neighbors.
    const from = text.slice(0, offset + first.length).toLowerCase().length;
    const to = text.slice(0, offset + run.length).toLowerCase().length;
    return titleLetter(first) + lower.slice(from, to);
  });
}

function titleLetter(letter: string): string {
  // Georgian has capitals but does not use them for titles.
  if (/[ა-ჿ]/.test(letter)) return letter;
  // Single characters that hold two letters, such as "ǆ", have their own title form.
  for (const [title, forms] of [["ǅ", "Ǆǅǆ"], ["ǈ", "Ǉǈǉ"], ["ǋ", "Ǌǋǌ"], ["ǲ", "Ǳǲǳ"]]) {
    if (forms.includes(letter)) return title;
  }
  if (letter === "ŉ") return letter.toUpperCase();
  // Ancient Greek letters keep an iota written beneath them, which toUpperCase() spells out.
  const [base, ...marks] = letter.normalize("NFD");
  if (marks.at(-1)?.codePointAt(0) === 0x345) return (base.toUpperCase() + marks.join("")).normalize("NFC");
  // "ß" uppercases to "SS" but starts a title as "Ss".
  const [first, ...rest] = letter.toUpperCase();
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

/** Orders by code point. The default sort compares UTF-16 units, which puts emoji before "Ａ". */
function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < left.length && i < right.length; i++) {
    if (left[i] !== right[i]) return left[i].codePointAt(0)! - right[i].codePointAt(0)!;
  }
  return left.length - right.length;
}

/** Formats with one decimal, rounding an exact tie to the even digit (0.25 is 0.2, 0.75 is 0.8). */
function formatHours(hours: number): string {
  if (Number.isNaN(hours)) return "nan";
  const sign = hours < 0 ? "-" : "";
  const size = Math.abs(hours);
  if (size === Infinity) return `${sign}inf`;
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`; // toFixed switches to an exponent here.
  // toFixed rounds ties up, which is wrong only for a quarter: three quarters goes up anyway.
  if (size % 1 === 0.25) return `${sign}${Math.trunc(size)}.2`;
  return sign + size.toFixed(1);
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = [...weeks.get(week)!].sort(([a, { hours: aHours }], [b, { hours: bHours }]) => {
      if (aHours !== bHours) return aHours > bHours ? -1 : 1;
      return compareText(a.toLowerCase(), b.toLowerCase());
    });
    for (const [name, { hours, projects }] of people) {
      total += hours;
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      const projectList = [...projects].sort(compareText).join(", ");
      out.push(`  ${name}${padding} ${formatHours(hours).padStart(5)}  ${projectList}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on malformed UTF-8 instead of mailing replacement characters, and keep any byte order mark.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
