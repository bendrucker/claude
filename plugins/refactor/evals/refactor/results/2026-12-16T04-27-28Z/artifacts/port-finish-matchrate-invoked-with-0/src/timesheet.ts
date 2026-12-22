import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// Characters Python's str.strip()/str.isspace() treat as whitespace. Unlike JS trim(),
// this includes \x1c-\x1f and \x85 and excludes the byte-order mark U+FEFF.
const PY_SPACE = "\\t\\n\\v\\f\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const LEADING_SPACE = new RegExp(`^[${PY_SPACE}]+`);
const TRAILING_SPACE = new RegExp(`[${PY_SPACE}]+$`);
// Line boundaries recognized by Python's str.splitlines().
const PY_LINE_BREAK = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c\\x1d\\x1e\\x85\\u2028\\u2029]");

const lstrip = (text: string): string => text.replace(LEADING_SPACE, "");
const strip = (text: string): string => lstrip(text).replace(TRAILING_SPACE, "");

function splitlines(text: string): string[] {
  const lines = text.split(PY_LINE_BREAK);
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

function makeDate(year: number, month: number, day: number): Date {
  const date = new Date(Date.UTC(2000, month - 1, day));
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

const isLeap = (year: number): boolean => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeap(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function isoWeekday(date: Date): number {
  return ((date.getUTCDay() + 6) % 7) + 1;
}

// Mirrors datetime.date.fromisoformat: YYYY-MM-DD, YYYYMMDD, YYYY-Www[-D], YYYYWww[D].
function parseIsoDate(text: string): Date | null {
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  if (match) {
    const [year, month, day] = match.slice(1).map(Number);
    if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
    return makeDate(year, month, day);
  }
  match = /^(\d{4})-W(\d{2})(?:-(\d))?$/.exec(text) ?? /^(\d{4})W(\d{2})(\d)?$/.exec(text);
  if (match) {
    const year = Number(match[1]);
    const week = Number(match[2]);
    const weekday = match[3] === undefined ? 1 : Number(match[3]);
    if (year < 1 || weekday < 1 || weekday > 7 || week < 1 || week > 53) return null;
    if (week === 53) {
      const first = isoWeekday(makeDate(year, 1, 1));
      if (!(first === 4 || (first === 3 && isLeap(year)))) return null;
    }
    // Monday of ISO week 1 is the Monday on or before Jan 4.
    const jan4 = makeDate(year, 1, 4);
    const week1Monday = jan4.getTime() - (isoWeekday(jan4) - 1) * 86_400_000;
    const date = new Date(week1Monday + ((week - 1) * 7 + weekday - 1) * 86_400_000);
    if (date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) return null;
    return date;
  }
  return null;
}

// Python's float() accepts any Unicode decimal digit; map them to ASCII first.
// Unicode decimal digits come in contiguous 0-9 runs, so the offset into the run is the value.
function asciiDigits(text: string): string {
  return text.replace(/\p{Nd}/gu, (digit) => {
    let start = digit.codePointAt(0)!;
    while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
    return String((digit.codePointAt(0)! - start) % 10);
  });
}

const DIGITS = "\\d(?:_?\\d)*";
const PY_FLOAT = new RegExp(`^[+-]?(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:[eE][+-]?${DIGITS})?$`);
const PY_SPECIAL = /^([+-]?)(inf|infinity|nan)$/i;

// Mirrors Python's float(): no hex, no empty string, underscores between digits, inf/nan words.
// Returns null where float() would raise ValueError.
function pyFloat(text: string): number | null {
  const value = asciiDigits(strip(text));
  const special = PY_SPECIAL.exec(value);
  if (special) {
    if (special[2].toLowerCase() === "nan") return NaN;
    return special[1] === "-" ? -Infinity : Infinity;
  }
  if (!PY_FLOAT.test(value)) return null;
  return Number(value.replaceAll("_", ""));
}

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of splitlines(text)) {
    if (strip(line) === "" || lstrip(line).startsWith("#")) continue;
    const fields = line.split(",").map(strip);
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    const day = parseIsoDate(dayText);
    const hours = pyFloat(hoursText);
    if (day === null || hours === null) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

// ISO 8601 week number, as date.isocalendar()[1]. The ISO year is deliberately dropped,
// matching the Python version, which groups by week number alone.
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (4 - isoWeekday(day)) * 86_400_000);
  const jan1 = makeDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - jan1.getTime()) / 86_400_000 / 7) + 1;
}

// Titlecase letters that differ from uppercase (Unicode Lt): DŽ, LJ, NJ, DZ.
const TITLECASE: Record<string, string> = {
  "Ǆ": "ǅ", "ǅ": "ǅ", "ǆ": "ǅ",
  "Ǉ": "ǈ", "ǈ": "ǈ", "ǉ": "ǈ",
  "Ǌ": "ǋ", "ǋ": "ǋ", "ǌ": "ǋ",
  "Ǳ": "ǲ", "ǲ": "ǲ", "ǳ": "ǲ",
};
const CASED = /[\p{Lowercase}\p{Uppercase}\p{Lt}]/u;

function toTitle(char: string): string {
  if (char in TITLECASE) return TITLECASE[char];
  const upper = Array.from(char.toUpperCase());
  return upper[0] + upper.slice(1).join("").toLowerCase();
}

// Mirrors Python's str.title(): a letter starts a word whenever the previous character is uncased.
function titleCase(text: string): string {
  let out = "";
  let previousCased = false;
  for (const char of text) {
    out += previousCased ? char.toLowerCase() : toTitle(char);
    previousCased = CASED.test(char);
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

// Compare by Unicode code point, as Python compares str.
function compareCodePoints(a: string, b: string): number {
  const left = Array.from(a);
  const right = Array.from(b);
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const diff = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (diff !== 0) return diff;
  }
  return left.length - right.length;
}

// Mirrors Python's f"{value:.1f}": round half to even on the exact binary value, and no
// exponent notation for large values. Ties at one decimal only occur for odd multiples of 0.05
// that are exactly representable, i.e. odd multiples of 0.25.
function fixed1(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value < 0 ? "-inf" : "inf";
  const sign = value < 0 || Object.is(value, -0) ? "-" : "";
  const magnitude = Math.abs(value);
  if (magnitude >= 1e21) return `${sign}${BigInt(magnitude)}.0`;
  if (Number.isInteger(magnitude * 4) && !Number.isInteger(magnitude * 2)) {
    let tenths = Math.floor(magnitude * 10);
    if (tenths % 2 === 1) tenths++;
    return `${sign}${Math.floor(tenths / 10)}.${tenths % 10}`;
  }
  return sign + magnitude.toFixed(1);
}

// Python's str.ljust pads by code points, not UTF-16 units.
const ljust = (text: string, width: number): string =>
  text + " ".repeat(Math.max(0, width - Array.from(text).length));

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    // Python sorts by (-hours, name.lower()); the total is summed in that same order.
    const names = [...people.keys()].sort((a, b) => {
      const ha = people.get(a)!.hours;
      const hb = people.get(b)!.hours;
      if (ha > hb) return -1;
      if (ha < hb) return 1;
      return compareCodePoints(a.toLowerCase(), b.toLowerCase());
    });
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours;
      const projectList = [...projects].sort(compareCodePoints).join(", ");
      out.push(`  ${ljust(name, 12)} ${fixed1(hours).padStart(5)}  ${projectList}`);
    }
  }
  out.push(`Total ${fixed1(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

function readInput(path: string | undefined): string {
  const bytes = readFileSync(path ?? 0);
  // Like Python's strict UTF-8 decode: keep a BOM as U+FEFF and fail on invalid bytes.
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
}

if (import.meta.main) {
  let text: string;
  try {
    text = readInput(process.argv[2]);
  } catch (error) {
    process.stderr.write(`timesheet: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  }
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
