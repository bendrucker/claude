// Summarize a timesheet export into weekly hours per person.
//
// Port of legacy/timesheet.py. The Python version is the oracle: every helper
// below reproduces the Python built-in it replaces (str.strip, splitlines,
// date.fromisoformat, float, isocalendar, str.title, sorted, "%5.1f"), because
// the JavaScript equivalents disagree on edge cases that real exports hit.
import { readFileSync } from "node:fs";
import {
  CASED_FLIP,
  CASE_IGNORABLE_FLIP,
  DIGIT_ZEROS,
  LOWER,
  LOWER_SAME,
  TITLE,
  TITLE_SAME,
} from "./pyunicode.ts";

/** A calendar day as a proleptic Gregorian ordinal (Python's date.toordinal()). */
export type Entry = { day: number; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// ---- Python str semantics ----------------------------------------------------

const char = (...cps: number[]) => String.fromCharCode(...cps);

/** Python str.isspace() characters (what str.strip() removes). */
const SPACE =
  String.raw`\t\n\v\f\r\x1c-\x1f \x85\xa0` + char(0x1680, 0x2000) + "-" + char(0x200a, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000);
const LEADING_SPACE = new RegExp(`^[${SPACE}]+`);
const TRAILING_SPACE = new RegExp(`[${SPACE}]+$`);
const ONE_SPACE = new RegExp(`^[${SPACE}]$`);
const lstrip = (s: string) => s.replace(LEADING_SPACE, "");
const strip = (s: string) => lstrip(s).replace(TRAILING_SPACE, "");

/** Python str.splitlines() boundaries. */
const LINE_BREAK = new RegExp(String.raw`\r\n|[\n\r\v\f\x1c\x1d\x1e\x85` + char(0x2028, 0x2029) + "]");

function splitLines(text: string): string[] {
  const lines = text.split(LINE_BREAK);
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

type Ranges = readonly (readonly [number, number])[];
const inRanges = (cp: number, ranges: Ranges) => ranges.some(([lo, hi]) => cp >= lo && cp <= hi);
const isCased = (cp: number) => /\p{Cased}/u.test(String.fromCodePoint(cp)) !== inRanges(cp, CASED_FLIP);
const isCaseIgnorable = (cp: number) =>
  /\p{Case_Ignorable}/u.test(String.fromCodePoint(cp)) !== inRanges(cp, CASE_IGNORABLE_FLIP);

/** Python's final-sigma rule for U+03A3 at index i. */
function isFinalSigma(cps: number[], i: number): boolean {
  let j = i - 1;
  while (j >= 0 && isCaseIgnorable(cps[j])) j--;
  if (j < 0 || !isCased(cps[j])) return false;
  j = i + 1;
  while (j < cps.length && isCaseIgnorable(cps[j])) j++;
  return j === cps.length || !isCased(cps[j]);
}

function lowerAt(cps: number[], i: number): string {
  const cp = cps[i];
  if (cp === 0x3a3) return char(isFinalSigma(cps, i) ? 0x3c2 : 0x3c3);
  if (inRanges(cp, LOWER_SAME)) return String.fromCodePoint(cp);
  return LOWER[cp] ?? String.fromCodePoint(cp).toLowerCase();
}

function titleOf(cp: number): string {
  if (inRanges(cp, TITLE_SAME)) return String.fromCodePoint(cp);
  return TITLE[cp] ?? String.fromCodePoint(cp).toUpperCase();
}

const codePoints = (s: string) => [...s].map((ch) => ch.codePointAt(0)!);

/** Python str.lower(). */
export function pyLower(s: string): string {
  const cps = codePoints(s);
  return cps.map((_, i) => lowerAt(cps, i)).join("");
}

/** Python str.title(): titlecase after an uncased character, lowercase after a cased one. */
export function pyTitle(s: string): string {
  const cps = codePoints(s);
  let out = "";
  let previousCased = false;
  for (let i = 0; i < cps.length; i++) {
    out += previousCased ? lowerAt(cps, i) : titleOf(cps[i]);
    previousCased = isCased(cps[i]);
  }
  return out;
}

/** Python str ordering: by code point, not UTF-16 unit. */
function compareStr(a: string, b: string): number {
  const x = codePoints(a);
  const y = codePoints(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i];
  return x.length - y.length;
}

const cpLength = (s: string) => [...s].length;

// ---- Python float() ----------------------------------------------------------

const DIGITS = String.raw`\d(?:_?\d)*`;
const FLOAT = new RegExp(String.raw`^[+-]?(?:(?:${DIGITS})?\.${DIGITS}|${DIGITS}\.?)(?:[eE][+-]?${DIGITS})?$`);
const SPECIAL = /^([+-]?)(inf|infinity|nan)$/i;

function digitValue(cp: number): number | undefined {
  for (const zero of DIGIT_ZEROS) if (cp >= zero && cp <= zero + 9) return cp - zero;
  return undefined;
}

/** Python float(str), or undefined where Python raises ValueError. */
export function pyFloat(text: string): number | undefined {
  let ascii = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    const digit = digitValue(cp);
    if (digit !== undefined) ascii += String(digit);
    else if (ONE_SPACE.test(ch)) ascii += " ";
    else if (cp < 0x80) ascii += ch;
    else return undefined;
  }
  ascii = ascii.trim();
  const special = SPECIAL.exec(ascii);
  if (special) {
    if (special[2].toLowerCase() === "nan") return NaN;
    return special[1] === "-" ? -Infinity : Infinity;
  }
  return FLOAT.test(ascii) ? Number(ascii.replaceAll("_", "")) : undefined;
}

// ---- Python datetime.date ----------------------------------------------------

const isLeap = (y: number) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
const DAYS_IN_MONTH = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const DAYS_BEFORE_MONTH = [0, 0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
const daysInMonth = (y: number, m: number) => (m === 2 && isLeap(y) ? 29 : DAYS_IN_MONTH[m]);

function daysBeforeYear(year: number): number {
  const y = year - 1;
  return y * 365 + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400);
}

const ordinal = (y: number, m: number, d: number) =>
  daysBeforeYear(y) + DAYS_BEFORE_MONTH[m] + (m > 2 && isLeap(y) ? 1 : 0) + d;

function yearOf(ord: number): number {
  let y = Math.floor(ord / 365.2425) + 1;
  while (daysBeforeYear(y + 1) < ord) y++;
  while (daysBeforeYear(y) >= ord) y--;
  return y;
}

function isoWeek1Monday(year: number): number {
  const first = ordinal(year, 1, 1);
  const weekday = (first + 6) % 7;
  return first - weekday + (weekday > 3 ? 7 : 0);
}

/** Python date.isocalendar()[1]. */
export function isoWeek(ord: number): number {
  const year = yearOf(ord);
  let week = Math.floor((ord - isoWeek1Monday(year)) / 7);
  if (week < 0) week = Math.floor((ord - isoWeek1Monday(year - 1)) / 7);
  else if (week >= 52 && ord >= isoWeek1Monday(year + 1)) week = 0;
  return week + 1;
}

const validYear = (y: number) => y >= 1 && y <= 9999;

/** Python date.fromisoformat(str) as an ordinal, or undefined where Python raises ValueError. */
export function pyDate(text: string): number | undefined {
  const calendar = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  if (calendar) {
    const [y, m, d] = calendar.slice(1).map(Number);
    if (!validYear(y) || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return undefined;
    return ordinal(y, m, d);
  }
  const week = /^(\d{4})-W(\d{2})(?:-(\d))?$/.exec(text) ?? /^(\d{4})W(\d{2})(\d)?$/.exec(text);
  if (week) {
    const y = Number(week[1]);
    const w = Number(week[2]);
    const wd = week[3] === undefined ? 1 : Number(week[3]);
    if (!validYear(y) || w < 1 || w > 53 || wd < 1 || wd > 7) return undefined;
    if (w === 53) {
      const firstWeekday = ordinal(y, 1, 1) % 7;
      if (!(firstWeekday === 4 || (firstWeekday === 3 && isLeap(y)))) return undefined;
    }
    const ord = isoWeek1Monday(y) + (w - 1) * 7 + (wd - 1);
    return validYear(yearOf(ord)) ? ord : undefined;
  }
  return undefined;
}

// ---- Python sorted() ---------------------------------------------------------

/**
 * CPython's list.sort for an `lt` predicate, including its exact result when
 * `lt` is not a consistent order (NaN hours compare false both ways). Lists under
 * 64 items use CPython's run detection plus binary insertion; longer lists use a
 * stable sort, which only differs from CPython when NaN hours are present.
 */
function pySort<T>(items: T[], lt: (a: T, b: T) => boolean): T[] {
  const a = [...items];
  const n = a.length;
  if (n < 2) return a;
  if (n >= 64) {
    return a
      .map((item, index) => ({ item, index }))
      .sort((x, y) => (lt(x.item, y.item) ? -1 : lt(y.item, x.item) ? 1 : x.index - y.index))
      .map(({ item }) => item);
  }
  const reverse = (lo: number, hi: number) => {
    for (let i = lo, j = hi - 1; i < j; i++, j--) [a[i], a[j]] = [a[j], a[i]];
  };
  // count_run: find the leading run, reversing it if descending.
  let run = 1;
  while (run < n && !lt(a[run], a[run - 1])) run++;
  if (run < n) {
    let descending = true;
    if (run > 1) {
      if (lt(a[0], a[run - 1])) descending = false;
      else reverse(0, run);
    }
    if (descending) {
      run++;
      let neq = 0;
      const reverseLastNeq = () => {
        if (neq) {
          neq++;
          reverse(run - neq, run);
          neq = 0;
        }
      };
      for (; run < n; run++) {
        if (lt(a[run], a[run - 1])) reverseLastNeq();
        else if (lt(a[run - 1], a[run])) break;
        else neq++;
      }
      reverseLastNeq();
      reverse(0, run);
      while (run < n && !lt(a[run], a[run - 1])) run++;
    }
  }
  // binarysort: insert the rest into the run.
  for (let start = run; start < n; start++) {
    const pivot = a[start];
    let l = 0;
    let r = start;
    while (l < r) {
      const p = l + ((r - l) >> 1);
      if (lt(pivot, a[p])) r = p;
      else l = p + 1;
    }
    a.splice(start, 1);
    a.splice(l, 0, pivot);
  }
  return a;
}

// ---- Python format(x, ".1f") -------------------------------------------------

/** Python format(x, ".1f"): round half to even on the exact binary value. */
export function fixed1(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (x === Infinity) return "inf";
  if (x === -Infinity) return "-inf";
  const sign = x < 0 || Object.is(x, -0) ? "-" : "";
  const a = Math.abs(x);
  let body: string;
  if (a >= 1e21) {
    body = `${BigInt(a)}.0`;
  } else if (Number.isInteger(a * 4) && (a * 4) % 2 === 1) {
    // Exactly halfway between two tenths (x.25 or x.75): toFixed rounds up, Python to even.
    const tenths = (BigInt(a * 4) * 5n) / 2n;
    const even = tenths % 2n === 0n ? tenths : tenths + 1n;
    body = `${even / 10n}.${even % 10n}`;
  } else {
    body = a.toFixed(1);
  }
  return sign + body;
}

// ---- timesheet ---------------------------------------------------------------

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of splitLines(text)) {
    if (strip(line) === "" || lstrip(line).startsWith("#")) continue;
    const fields = line.split(",").map(strip);
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    const day = pyDate(dayText);
    const hours = day === undefined ? undefined : pyFloat(hoursText);
    if (day === undefined || hours === undefined) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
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
    slot.projects.add(pyTitle(project));
  }
  return weeks;
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    // Python: sorted(people, key=lambda p: (-hours, p.lower()))
    const keyed = [...weeks.get(week)!].map(([name, slot]) => ({ name, slot, neg: -slot.hours, lower: pyLower(name) }));
    const ordered = pySort(keyed, (x, y) => (x.neg !== y.neg ? x.neg < y.neg : compareStr(x.lower, y.lower) < 0));
    for (const { name, slot } of ordered) {
      total += slot.hours;
      const projects = [...slot.projects].sort(compareStr).join(", ");
      const padded = name + " ".repeat(Math.max(0, 12 - cpLength(name)));
      out.push(`  ${padded} ${fixed1(slot.hours).padStart(5)}  ${projects}`);
    }
  }
  out.push(`Total ${fixed1(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

/** Read like Python's open(..., encoding="utf-8"): strict UTF-8, BOM kept, universal newlines. */
function readText(source: string | number): string {
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(source));
  return text.replace(/\r\n?/g, "\n");
}

if (import.meta.main) {
  try {
    const { entries, skipped } = parse(readText(process.argv[2] ?? 0));
    process.stdout.write(render(summarize(entries), skipped));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}\n`);
    process.exit(1);
  }
}
