import { readFileSync } from "node:fs";

// This module mirrors legacy/timesheet.py exactly, including where Python's
// str / float / date semantics differ from JavaScript's.

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// --- Python str helpers -----------------------------------------------------

// str.splitlines() boundaries (\r\n counts as one).
const LINE_BREAKS = /\r\n|[\n\r\v\f\x1c\x1d\x1e\x85\u2028\u2029]/;

function splitLines(text: string): string[] {
  const lines = text.split(LINE_BREAKS);
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

// str.isspace() characters. JS \s differs: it includes U+FEFF and omits \x1c-\x1f and \x85.
const PY_SPACE = "[\\t\\n\\v\\f\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const LEADING_SPACE = new RegExp(`^${PY_SPACE}+`);
const TRAILING_SPACE = new RegExp(`${PY_SPACE}+$`);
const pyLstrip = (s: string): string => s.replace(LEADING_SPACE, "");
const pyStrip = (s: string): string => pyLstrip(s).replace(TRAILING_SPACE, "");

// Compare by code point, as Python does; JS compares UTF-16 code units.
function compareCodePoints(a: string, b: string): number {
  const ai = a[Symbol.iterator]();
  const bi = b[Symbol.iterator]();
  for (;;) {
    const x = ai.next();
    const y = bi.next();
    if (x.done) return y.done ? 0 : -1;
    if (y.done) return 1;
    const diff = x.value.codePointAt(0)! - y.value.codePointAt(0)!;
    if (diff !== 0) return diff;
  }
}

const CASED = /[\p{Uppercase}\p{Lowercase}\p{Lt}]/u;
// Titlecase letters whose titlecase differs from both upper and lower case.
const TITLE_DIGRAPHS: Record<string, string> = {
  "Ǆ": "ǅ", "ǅ": "ǅ", "ǆ": "ǅ",
  "Ǉ": "ǈ", "ǈ": "ǈ", "ǉ": "ǈ",
  "Ǌ": "ǋ", "ǋ": "ǋ", "ǌ": "ǋ",
  "Ǳ": "ǲ", "ǲ": "ǲ", "ǳ": "ǲ",
};

// str.title(): the first cased letter of each run of cased letters is titlecased, the rest lowercased.
function pyTitle(text: string): string {
  const chars = [...text];
  let out = "";
  let inWord = false;
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (!CASED.test(c)) {
      out += c;
      inWord = false;
      continue;
    }
    if (!inWord) {
      const upper = c.toUpperCase();
      // Multi-char uppercase (e.g. "ß" -> "SS") titlecases to "Ss".
      out += TITLE_DIGRAPHS[c] ?? ([...upper].length > 1 ? upper[0] + upper.slice(1).toLowerCase() : upper);
    } else if (c === "Σ") {
      // Final sigma: preceded by a cased letter and not followed by one.
      out += i + 1 < chars.length && CASED.test(chars[i + 1]) ? "σ" : "ς";
    } else {
      out += c.toLowerCase();
    }
    inWord = true;
  }
  return out;
}

// --- Python date.fromisoformat ---------------------------------------------

const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function utcDate(year: number, month: number, dayOfMonth: number): Date {
  const d = new Date(0);
  d.setUTCFullYear(year, month - 1, dayOfMonth); // Date.UTC would map years 0-99 to 19xx
  return d;
}

// Monday of ISO week 1 of `year` is the Monday on or before Jan 4.
function isoWeek1Monday(year: number): Date {
  const jan4 = utcDate(year, 1, 4);
  return new Date(jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * 86_400_000);
}

function parseIsoDate(text: string): Date | null {
  let m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(text);
  // Python accepts only YYYY-MM-DD or YYYYMMDD, not mixed.
  if (m && (text.length === 10 || text.length === 8)) {
    const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (year < 1 || month < 1 || month > 12) return null;
    if (day < 1 || day > DAYS_IN_MONTH[month - 1] + (month === 2 && isLeap(year) ? 1 : 0)) return null;
    return utcDate(year, month, day);
  }
  // ISO week dates: YYYY-Www[-D], YYYYWww[D].
  m = /^(\d{4})(-?)W(\d{2})(?:(-?)(\d))?$/.exec(text);
  if (m) {
    const [, y, dash, w, dash2, d] = m;
    if (d !== undefined && dash !== dash2) return null;
    const year = Number(y);
    const week = Number(w);
    const weekday = d === undefined ? 1 : Number(d);
    if (year < 1 || week < 1 || weekday < 1 || weekday > 7) return null;
    const weeksInYear = isoWeek1Monday(year + 1).getTime() - isoWeek1Monday(year).getTime();
    if (week > weeksInYear / (7 * 86_400_000)) return null;
    const result = new Date(isoWeek1Monday(year).getTime() + ((week - 1) * 7 + weekday - 1) * 86_400_000);
    return result.getUTCFullYear() > 9999 ? null : result;
  }
  return null;
}

// --- Python float() ---------------------------------------------------------

// Digit value of a Unicode decimal digit (Nd). Each Nd block is a run of ten starting at zero.
function decimalDigitValue(ch: string): number {
  const cp = ch.codePointAt(0)!;
  let start = cp;
  while (start > 0 && /^\p{Nd}$/u.test(String.fromCodePoint(start - 1))) start--;
  return (cp - start) % 10;
}

function pyFloat(text: string): number | null {
  let s = pyStrip(text);
  s = s.replace(/\p{Nd}/gu, (ch) => (/[0-9]/.test(ch) ? ch : String(decimalDigitValue(ch))));
  const special = /^([+-]?)(inf|infinity|nan)$/i.exec(s);
  if (special) {
    if (special[2].toLowerCase() === "nan") return Number.NaN;
    return special[1] === "-" ? -Infinity : Infinity;
  }
  const digits = "[0-9]+(?:_[0-9]+)*";
  const grammar = new RegExp(`^[+-]?(?:${digits}(?:\\.(?:${digits})?)?|\\.${digits})(?:[eE][+-]?${digits})?$`);
  if (!grammar.test(s)) return null;
  return Number(s.replaceAll("_", ""));
}

// --- Python format(x, "<width>.1f") -----------------------------------------

// Python rounds the exact binary value half-to-even; Number.prototype.toFixed rounds ties up.
function formatFixed1(x: number, width: number): string {
  let body: string;
  if (Number.isNaN(x)) body = "nan";
  else if (!Number.isFinite(x)) body = x < 0 ? "-inf" : "inf";
  else {
    const negative = x < 0 || Object.is(x, -0);
    const view = new DataView(new ArrayBuffer(8));
    view.setFloat64(0, Math.abs(x));
    const bits = view.getBigUint64(0);
    const exponentBits = Number((bits >> 52n) & 0x7ffn);
    let mantissa = bits & 0xfffffffffffffn;
    let exponent: number;
    if (exponentBits === 0) exponent = -1074;
    else {
      mantissa |= 1n << 52n;
      exponent = exponentBits - 1075;
    }
    // |x| * 10 = mantissa * 10 * 2^exponent
    let tenths: bigint;
    if (exponent >= 0) tenths = (mantissa * 10n) << BigInt(exponent);
    else {
      const numerator = mantissa * 10n;
      const denominator = 1n << BigInt(-exponent);
      tenths = numerator / denominator;
      const twiceRemainder = (numerator % denominator) * 2n;
      if (twiceRemainder > denominator || (twiceRemainder === denominator && tenths % 2n === 1n)) tenths += 1n;
    }
    const digits = tenths.toString().padStart(2, "0");
    body = `${negative ? "-" : ""}${digits.slice(0, -1)}.${digits.slice(-1)}`;
  }
  return body.padStart(width);
}

// --- Port -------------------------------------------------------------------

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of splitLines(text)) {
    if (pyStrip(line) === "" || pyLstrip(line).startsWith("#")) continue;
    const fields = line.split(",").map(pyStrip);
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

// ISO 8601 week number (date.isocalendar()[1]).
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (3 - ((day.getUTCDay() + 6) % 7)) * 86_400_000);
  const jan1 = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - jan1.getTime()) / (7 * 86_400_000)) + 1;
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
    slot.projects.add(pyTitle(project));
  }
  return weeks;
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    // Python sorts on (-hours, name.lower()); the sort is stable on ties.
    const names = [...people.keys()].sort((a, b) => {
      const ha = -people.get(a)!.hours;
      const hb = -people.get(b)!.hours;
      if (ha < hb) return -1;
      if (hb < ha) return 1;
      return compareCodePoints(a.toLowerCase(), b.toLowerCase());
    });
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // summed in sorted order, as Python does
      const padded = name + " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${padded} ${formatFixed1(hours, 5)}  ${[...projects].sort(compareCodePoints).join(", ")}`);
    }
  }
  out.push(`Total ${formatFixed1(total, 0)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Python reads strict UTF-8 and keeps a leading BOM; node's "utf8" would replace bad bytes.
  const bytes = readFileSync(process.argv[2] ?? 0);
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
