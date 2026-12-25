import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// Every character that ends a line in an export, including form feeds and Unicode separators.
const LINE_BREAK = /[\n\v\f\r\x1c-\x1e\x85\u{2028}\u{2029}]/u;

// Unlike String.prototype.trim, this strips \x1c-\x1f and \x85 and keeps a byte order mark.
const OUTER_SPACE = /^[\p{White_Space}\x1c-\x1f]+|[\p{White_Space}\x1c-\x1f]+$/gu;

function strip(text: string): string {
  return text.replace(OUTER_SPACE, "");
}

function utcDate(year: number, month: number, dayOfMonth: number): Date {
  // Date.UTC would read years below 100 as 19xx.
  return new Date(new Date(0).setUTCFullYear(year, month - 1, dayOfMonth));
}

/** Reads an ISO 8601 calendar date or week date, in basic or extended form. */
function parseDay(text: string): Date | undefined {
  const match = /^(\d{4})(-?)(?:(\d\d)\2(\d\d)|W(\d\d)(?:\2([1-7]))?)$/.exec(text);
  if (!match) return undefined;
  const year = Number(match[1]);
  if (year === 0) return undefined;
  if (match[3] !== undefined) {
    const month = Number(match[3]);
    const day = utcDate(year, month, Number(match[4]));
    // An impossible date such as February 30 rolls over into another month.
    return month >= 1 && month <= 12 && day.getUTCMonth() === month - 1 ? day : undefined;
  }
  const week = Number(match[5]);
  const january4 = utcDate(year, 1, 4);
  const mondayOffset = (january4.getUTCDay() + 6) % 7;
  const monday = new Date(january4.getTime() + ((week - 1) * 7 - mondayOffset) * DAY_MS);
  if (week === 0 || weekOf(monday) !== week) return undefined;
  const day = new Date(monday.getTime() + (Number(match[6] ?? 1) - 1) * DAY_MS);
  return day.getUTCFullYear() <= 9999 ? day : undefined;
}

/** Maps any Unicode decimal digit to ASCII. Digits are encoded in runs of ten starting at zero. */
function asciiDigit(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

/** Number() alone would read a blank field as 0 and accept hex. */
function parseHours(text: string): number | undefined {
  const ascii = text.replace(/\p{Nd}/gu, asciiDigit);
  const special = /^([+-]?)(?:(inf|infinity)|nan)$/i.exec(ascii);
  if (special) return special[2] ? Number(`${special[1]}Infinity`) : Number.NaN;
  if (!/^[+-]?(?:\d+(?:_\d+)*(?:\.(?:\d+(?:_\d+)*)?)?|\.\d+(?:_\d+)*)(?:e[+-]?\d+(?:_\d+)*)?$/i.test(ascii)) {
    return undefined;
  }
  return Number(ascii.replaceAll("_", ""));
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

/** ISO 8601 week number: weeks start on Monday and belong to the year of their Thursday. */
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (3 - ((day.getUTCDay() + 6) % 7)) * DAY_MS);
  const january1 = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - january1.getTime()) / DAY_MS / 7) + 1;
}

// Upper, title, and lower forms of the letters that are digraphs.
const DIGRAPHS = "ǄǅǆǇǈǉǊǋǌǱǲǳ";

/** Unicode title case of one character, which JavaScript only offers as upper case. */
function titleChar(char: string): string {
  const digraph = DIGRAPHS.indexOf(char);
  if (digraph >= 0) return DIGRAPHS[digraph - (digraph % 3) + 1];
  // Georgian letters have capitals but no title case.
  if (/[\u{10d0}-\u{10ff}]/u.test(char)) return char;
  const upper = char.toUpperCase();
  const [first, ...rest] = upper;
  if (rest.length === 0 || char === "ŉ") return upper;
  // One character became several: sharp s, ligatures, and Greek letters with an iota subscript.
  const titled = first + rest.join("").toLowerCase().replaceAll("ι", "\u{345}");
  return rest.length === 1 ? titled.normalize("NFC") : titled;
}

/** Capitalizes each run of letters, so "data-eng" and "o'brien" become "Data-Eng" and "O'Brien". */
function titleCase(text: string): string {
  return text.replace(/\p{Cased}+/gu, (run, offset: number) => {
    let out = "";
    let index = offset;
    for (const char of run) {
      if (out === "") out = titleChar(char);
      else if (char === "Σ") out += isFinalSigma(text, index) ? "ς" : "σ";
      else out += char.toLowerCase();
      index += char.length;
    }
    return out;
  });
}

function isFinalSigma(text: string, index: number): boolean {
  return (
    /[\p{Cased}--\p{Case_Ignorable}]\p{Case_Ignorable}*$/v.test(text.slice(0, index)) &&
    !/^\p{Case_Ignorable}*[\p{Cased}--\p{Case_Ignorable}]/v.test(text.slice(index + 1))
  );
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

/** Orders by code point: UTF-8 byte order matches it, and the default UTF-16 order does not. */
function compareText(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

/** One decimal, with exact ties rounded to the even digit. */
function formatHours(hours: number): string {
  if (Number.isNaN(hours)) return "nan";
  const size = Math.abs(hours);
  if (size === Infinity) return hours > 0 ? "inf" : "-inf";
  // toFixed switches to exponent notation here.
  if (size >= 1e21) return `${BigInt(hours)}.0`;
  // Only .25 and .75 are exact ties in binary. toFixed rounds both up, which is right for .75.
  if (size % 1 === 0.25) return hours.toFixed(2).slice(0, -1);
  return hours.toFixed(1);
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = [...weeks.get(week)!].sort(([a, { hours: aHours }], [b, { hours: bHours }]) =>
      aHours === bHours ? compareText(a.toLowerCase(), b.toLowerCase()) : bHours - aHours,
    );
    for (const [name, { hours, projects }] of people) {
      // Summing in printed order keeps floating-point rounding of the total stable.
      total += hours;
      // Pad by code point, because padEnd counts an emoji as two.
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      const projectList = [...projects].sort(compareText).join(", ");
      out.push(`  ${name}${padding} ${formatHours(hours).padStart(5)}  ${projectList}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 instead of mailing a report with replacement characters.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
