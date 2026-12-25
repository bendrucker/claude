import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// The line breaks and whitespace that Python's str.splitlines() and str.strip() recognize. JavaScript's
// trim() differs: it strips U+FEFF (so a byte order mark would vanish) and keeps U+001C-U+001F and U+0085.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\p{Zl}\p{Zp}]/u;
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const OUTER_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");

function strip(text: string): string {
  return text.replace(OUTER_SPACE, "");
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
    if (day === undefined || hours === undefined) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

function utcDay(year: number, month: number, day: number): Date {
  // Date.UTC() would read years 0-99 as 1900-1999.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

function mondayOfWeekOne(year: number): number {
  const january4 = utcDay(year, 1, 4);
  return january4.getTime() - ((january4.getUTCDay() + 6) % 7) * DAY_MS;
}

/** Reads the ISO 8601 dates that Python's date.fromisoformat() accepts, calendar or week based. */
function parseDay(text: string): Date | undefined {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const [year, month, day] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const date = utcDay(year, month, day);
    // An impossible day such as February 30 rolls over into another month.
    return year > 0 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : undefined;
  }
  const weekly = /^(\d{4})(-?)W(\d\d)(?:\2([1-7]))?$/.exec(text);
  if (weekly) {
    const [year, week, weekday] = [weekly[1], weekly[3], weekly[4] ?? "1"].map(Number);
    const monday = mondayOfWeekOne(year) + (week - 1) * 7 * DAY_MS;
    const date = new Date(monday + (weekday - 1) * DAY_MS);
    const exists = year > 0 && week > 0 && monday < mondayOfWeekOne(year + 1);
    return exists && date.getUTCFullYear() > 0 && date.getUTCFullYear() < 10_000 ? date : undefined;
  }
  return undefined;
}

/** Reads the numbers that Python's float() accepts, including digits from any script. */
function parseHours(text: string): number | undefined {
  const ascii = text.replace(/[^\0-\x7f]/gu, (char) => (/\p{Nd}/u.test(char) ? String(digitValue(char)) : char));
  const special = /^([+-]?)(?:(inf|infinity)|nan)$/i.exec(ascii);
  if (special) return special[2] ? Number(`${special[1]}Infinity`) : NaN;
  const digits = "\\d+(?:_\\d+)*";
  const number = new RegExp(`^[+-]?(?:${digits}\\.?(?:${digits})?|\\.${digits})(?:e[+-]?${digits})?$`, "i");
  return number.test(ascii) ? Number(ascii.replaceAll("_", "")) : undefined;
}

function digitValue(char: string): number {
  // Unicode encodes decimal digits in contiguous runs of ten, zero first.
  const code = char.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return (code - start) % 10;
}

function isoWeek(day: Date): number {
  // An ISO week belongs to the year that contains its Thursday.
  const thursday = new Date(day.getTime() + (3 - ((day.getUTCDay() + 6) % 7)) * DAY_MS);
  return Math.floor((thursday.getTime() - mondayOfWeekOne(thursday.getUTCFullYear())) / (7 * DAY_MS)) + 1;
}

// Letters whose titlecase form is a character of its own, such as U+01C6 -> U+01C5.
const TITLECASE = new Map([["ŉ", "ʼN"]]);
for (let code = 0x01c5; code <= 0x1ffc; code++) {
  const char = String.fromCharCode(code);
  if (!/\p{Lt}/u.test(char)) continue;
  for (const form of [char, char.toLowerCase(), char.toUpperCase()]) TITLECASE.set(form, char);
}

const COMBINING_IOTA = String.fromCharCode(0x0345);

function titleChar(char: string): string {
  if (/[ა-ჿ]/.test(char)) return char; // Georgian has capitals but does not titlecase with them.
  const [first, ...rest] = char.toUpperCase();
  return TITLECASE.get(char) ?? first + rest.join("").toLowerCase().replace("ι", COMBINING_IOTA);
}

/** Matches Python's str.title(): a word starts after any uncased character, so "o'brien" gives "O'Brien". */
function titleCase(text: string): string {
  return text
    .replace(/(?<=[\p{Cased}--\p{Case_Ignorable}]\p{Case_Ignorable}*)Σ(?!\p{Case_Ignorable}*[\p{Cased}--\p{Case_Ignorable}])/gv, "ς")
    .replace(/(\p{Cased})(\p{Cased}*)/gu, (_, first: string, rest: string) =>
      titleChar(first) + Array.from(rest, (char) => char.toLowerCase()).join(""),
    );
}

export function summarize(entries: Entry[]): Weeks {
  const weeks: Weeks = new Map();
  for (const { day, person, hours, project } of entries) {
    const week = isoWeek(day);
    if (!weeks.has(week)) weeks.set(week, new Map());
    const people = weeks.get(week)!;
    if (!people.has(person)) people.set(person, { hours: 0, projects: new Set() });
    const slot = people.get(person)!;
    slot.hours += hours;
    slot.projects.add(titleCase(project));
  }
  return weeks;
}

/** Orders by code point, which UTF-8 bytes preserve and UTF-16 code units do not. */
function byCodePoint(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

/** Matches Python's ".1f" format, which rounds an exact tie to the even digit: 8.25 gives "8.2". */
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  const sign = value < 0 ? "-" : "";
  const size = Math.abs(value);
  if (size === Infinity) return `${sign}inf`;
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`; // toFixed() switches to an exponent here.
  // The only other tie, .75, rounds to .8 under both rules.
  return size % 1 === 0.25 ? `${sign}${Math.trunc(size)}.2` : `${sign}${size.toFixed(1)}`;
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = [...weeks.get(week)!].sort(([a, { hours: hoursA }], [b, { hours: hoursB }]) => {
      if (hoursA === hoursB) return byCodePoint(a.toLowerCase(), b.toLowerCase());
      return hoursA > hoursB ? -1 : hoursA < hoursB ? 1 : 0;
    });
    for (const [name, { hours, projects }] of people) {
      total += hours; // In printed order: floating-point sums depend on it.
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(byCodePoint).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 instead of mailing replacement characters, and keep a byte order mark.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
