import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// Exports carry form feeds and bare carriage returns between rows, not only newlines.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\p{Zl}\p{Zp}]/u;

// Unlike String.trim, this keeps a byte order mark and removes \x1c-\x1f and \x85.
const EDGE_SPACE = /^[\p{White_Space}\x1c-\x1f]+|[\p{White_Space}\x1c-\x1f]+$/gu;

const IOTA_SUBSCRIPT = String.fromCodePoint(0x345);

function strip(text: string): string {
  return text.replace(EDGE_SPACE, "");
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

/** Accepts YYYY-MM-DD, YYYYMMDD, and ISO week dates (YYYY-Www[-D], YYYYWww[D]) in years 1-9999. */
function parseDay(text: string): Date | null {
  const calendar = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text) ?? /^(\d{4})(\d\d)(\d\d)$/.exec(text);
  if (calendar) {
    const iso = calendar.slice(1).join("-");
    const day = new Date(`${iso}T00:00:00Z`);
    // Date rolls 2026-02-29 over to March 1, so check that the date survived.
    const valid = !Number.isNaN(day.getTime()) && day.toISOString().startsWith(iso);
    return valid && calendar[1] !== "0000" ? day : null;
  }

  const weekDate = /^(\d{4})-W(\d\d)(?:-(\d))?$/.exec(text) ?? /^(\d{4})W(\d\d)(\d)?$/.exec(text);
  if (!weekDate) return null;
  const [week, weekday] = [Number(weekDate[2]), Number(weekDate[3] ?? 1)];
  if (weekDate[1] === "0000" || week < 1 || week > 53 || weekday < 1 || weekday > 7) return null;
  const january4 = new Date(`${weekDate[1]}-01-04T00:00:00Z`);
  const firstMonday = january4.getTime() - daysSinceMonday(january4) * DAY_MS;
  const day = new Date(firstMonday + ((week - 1) * 7 + weekday - 1) * DAY_MS);
  return isoWeek(day) === week && day.getUTCFullYear() <= 9999 ? day : null;
}

/** Accepts decimal numbers in any script's digits, `_` between digits, and inf/nan; null if malformed. */
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  const special = /^([+-]?)(?:(inf|infinity)|nan)$/i.exec(ascii);
  if (special) return special[2] ? Number(`${special[1]}Infinity`) : NaN;
  if (!/^[+-]?(?:\d+(?:_\d+)*\.?|(?:\d+(?:_\d+)*)?\.\d+(?:_\d+)*)(?:e[+-]?\d+(?:_\d+)*)?$/i.test(ascii)) return null;
  return Number(ascii.replaceAll("_", ""));
}

/** Unicode assigns decimal digits in consecutive runs of ten, each starting at zero. */
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let zero = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
  return String((code - zero) % 10);
}

function daysSinceMonday(day: Date): number {
  return (day.getUTCDay() + 6) % 7;
}

/** ISO 8601 week number: weeks start on Monday and belong to the year of their Thursday. */
function isoWeek(day: Date): number {
  const thursday = new Date(day.getTime() + (3 - daysSinceMonday(day)) * DAY_MS);
  const yearStart = new Date(thursday);
  yearStart.setUTCMonth(0, 1);
  return Math.floor((thursday.getTime() - yearStart.getTime()) / (7 * DAY_MS)) + 1;
}

/** Capitalizes every letter that does not follow a letter, so "data-eng" becomes "Data-Eng". */
function titleCase(text: string): string {
  let out = "";
  let afterLetter = false;
  let index = 0;
  for (const char of text) {
    if (!afterLetter) out += titleChar(char);
    else if (char === "Σ") out += lowerSigma(text.slice(0, index), text.slice(index + 1));
    else out += char.toLowerCase();
    afterLetter = /\p{Cased}/u.test(char);
    index += char.length;
  }
  return out;
}

function lowerSigma(before: string, after: string): string {
  const endsWord = /\p{Cased}\p{Case_Ignorable}*$/u.test(before) && !/^\p{Case_Ignorable}*\p{Cased}/u.test(after);
  return endsWord ? "ς" : "σ";
}

/** JavaScript has no titlecase mapping; these are the letters where it is not upper + lower. */
function titleChar(char: string): string {
  if (/[ა-ჿ]/.test(char)) return char; // Georgian has no titlecase
  if (char === "ŉ") return "ʼN";
  const digraph = "ǄǅǆǇǈǉǊǋǌǱǲǳ".indexOf(char);
  if (digraph !== -1) return "ǅǈǋǲ"[Math.floor(digraph / 3)];
  const decomposed = char.normalize("NFD"); // Greek keeps its iota subscript
  if (decomposed.length > 1 && decomposed.endsWith(IOTA_SUBSCRIPT)) {
    const base = decomposed.slice(0, -1).toUpperCase().normalize("NFC");
    return base.length === 1 ? (base + IOTA_SUBSCRIPT).normalize("NFC") : base + IOTA_SUBSCRIPT;
  }
  const [first, ...rest] = char.toUpperCase();
  return first + rest.join("").toLowerCase();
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

/** Orders by code point. The default sort uses UTF-16 units, which puts emoji before "Ｑ". */
function compareText(a: string, b: string): number {
  const [left, right] = [[...a], [...b]];
  for (let i = 0; i < left.length && i < right.length; i++) {
    if (left[i] !== right[i]) return left[i].codePointAt(0)! - right[i].codePointAt(0)!;
  }
  return left.length - right.length;
}

/** One decimal, with exact ties going to the even digit: 8.25 is "8.2". toFixed gives "8.3". */
function formatHours(hours: number): string {
  if (Number.isNaN(hours)) return "nan";
  const sign = hours < 0 ? "-" : "";
  const size = Math.abs(hours);
  if (size === Infinity) return `${sign}inf`;
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`; // toFixed switches to exponent notation
  // Only .25 and .75 are exact ties in binary, and toFixed already rounds .75 to .8.
  return sign + (size % 1 === 0.25 ? `${Math.trunc(size)}.2` : size.toFixed(1));
}

function padName(name: string): string {
  return name + " ".repeat(Math.max(0, 12 - [...name].length));
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = [...weeks.get(week)!].sort(([a, { hours: x }], [b, { hours: y }]) => {
      if (x !== y) return x > y ? -1 : x < y ? 1 : 0;
      return compareText(a.toLowerCase(), b.toLowerCase());
    });
    for (const [name, { hours, projects }] of people) {
      total += hours;
      const names = [...projects].sort(compareText).join(", ");
      out.push(`  ${padName(name)} ${formatHours(hours).padStart(5)}  ${names}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 rather than mail a report with replacement characters in it.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const { entries, skipped } = parse(decoder.decode(readFileSync(process.argv[2] ?? 0)));
  process.stdout.write(render(summarize(entries), skipped));
}
