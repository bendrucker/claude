// Reimplementations of the CPython builtins legacy/timesheet.py relied on. The JS
// equivalents (trim, toLowerCase, Number, toFixed, Date parsing, sort) differ in edge
// cases that real timeclock exports hit, so each helper here follows CPython 3.14.
import { PY_UNICODE } from "./pyunicode-data.ts";

type Range = readonly (readonly number[])[];

function inRanges(ranges: Range, cp: number): boolean {
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const [start, end] = ranges[mid];
    if (cp < start) hi = mid - 1;
    else if (cp > end) lo = mid + 1;
    else return true;
  }
  return false;
}

function buildMap(runs: Range, multi: Readonly<Record<string, string>>): Map<number, string> {
  const map = new Map<number, string>();
  for (const [start, end, delta, step] of runs) {
    for (let cp = start; cp <= end; cp += step) map.set(cp, String.fromCodePoint(cp + delta));
  }
  for (const [cp, mapped] of Object.entries(multi)) map.set(Number(cp), mapped);
  return map;
}

const TITLE = buildMap(PY_UNICODE.title, PY_UNICODE.titleMulti);
const LOWER = buildMap(PY_UNICODE.lower, PY_UNICODE.lowerMulti);
const CAPITAL_SIGMA = 0x3a3;

const isSpace = (cp: number) => inRanges(PY_UNICODE.space, cp);
const isCased = (cp: number) => inRanges(PY_UNICODE.cased, cp);
const isCaseIgnorable = (cp: number) => inRanges(PY_UNICODE.ignorable, cp);

const codePoints = (text: string): number[] => Array.from(text, (ch) => ch.codePointAt(0)!);

/** str.strip() / str.lstrip() with no arguments. */
export function pyStrip(text: string, right = true): string {
  const cps = codePoints(text);
  let start = 0;
  let end = cps.length;
  while (start < end && isSpace(cps[start])) start++;
  while (right && end > start && isSpace(cps[end - 1])) end--;
  return String.fromCodePoint(...cps.slice(start, end));
}

// U+2028 and U+2029 are written as escapes in a string: as literal characters they end a regex literal.
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c-\\x1e\\x85\\u2028\\u2029]");

/** str.splitlines(): \n, \r, \r\n, \v, \f, \x1c-\x1e, \x85, U+2028, U+2029. */
export function pySplitlines(text: string): string[] {
  const lines = text.split(LINE_BREAK);
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

// CPython's Final_Sigma rule: \p{cased}\p{case-ignorable}* Σ !(\p{case-ignorable}* \p{cased})
function lowerSigma(cps: number[], i: number): string {
  let j = i - 1;
  while (j >= 0 && isCaseIgnorable(cps[j])) j--;
  let final = j >= 0 && isCased(cps[j]);
  if (final) {
    j = i + 1;
    while (j < cps.length && isCaseIgnorable(cps[j])) j++;
    final = j === cps.length || !isCased(cps[j]);
  }
  return final ? "ς" : "σ";
}

function lowerAt(cps: number[], i: number): string {
  const cp = cps[i];
  if (cp === CAPITAL_SIGMA) return lowerSigma(cps, i);
  return LOWER.get(cp) ?? String.fromCodePoint(cp);
}

/** str.lower() */
export function pyLower(text: string): string {
  const cps = codePoints(text);
  return cps.map((_, i) => lowerAt(cps, i)).join("");
}

/** str.title() */
export function pyTitle(text: string): string {
  const cps = codePoints(text);
  let out = "";
  let previousIsCased = false;
  for (let i = 0; i < cps.length; i++) {
    const cp = cps[i];
    out += previousIsCased ? lowerAt(cps, i) : (TITLE.get(cp) ?? String.fromCodePoint(cp));
    previousIsCased = isCased(cp);
  }
  return out;
}

/** str.ljust(width): pads by code points, not UTF-16 units. */
export function pyLjust(text: string, width: number): string {
  return text + " ".repeat(Math.max(0, width - codePoints(text).length));
}

/** Compares strings by code point, as Python does (JS compares UTF-16 units). */
export function compareCodePoints(a: string, b: string): number {
  const x = codePoints(a);
  const y = codePoints(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (x[i] !== y[i]) return x[i] - y[i];
  }
  return x.length - y.length;
}

function decimalValue(cp: number): number | undefined {
  for (const zero of PY_UNICODE.decimalZeros) {
    if (cp >= zero && cp < zero + 10) return cp - zero;
  }
  return undefined;
}

const FLOAT_SPECIAL = /^[+-]?(inf|infinity|nan)$/i;
const FLOAT_DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

/** float(text), returning undefined where Python raises ValueError. */
export function pyFloat(text: string): number | undefined {
  // Non-ASCII decimal digits and whitespace become ASCII; anything else non-ASCII is invalid.
  let ascii = "";
  for (const cp of codePoints(text)) {
    if (cp < 0x80) ascii += String.fromCharCode(cp);
    else if (isSpace(cp)) ascii += " ";
    else {
      const digit = decimalValue(cp);
      if (digit === undefined) return undefined;
      ascii += String(digit);
    }
  }
  // float() then strips only C whitespace, so e.g. "\x1f1" stays invalid even though str.strip() removes \x1f.
  ascii = ascii.replace(/^[ \t\n\v\f\r]+|[ \t\n\v\f\r]+$/g, "");
  if (ascii.includes("_")) {
    // Underscores are allowed only between two digits.
    if (!/^[^_]*(?:(?<=\d)_(?=\d)[^_]*)*$/.test(ascii)) return undefined;
    ascii = ascii.replaceAll("_", "");
  }
  const special = FLOAT_SPECIAL.exec(ascii);
  if (special) {
    const sign = ascii.startsWith("-") ? -1 : 1;
    return special[1].toLowerCase() === "nan" ? NaN : sign * Infinity;
  }
  if (!FLOAT_DECIMAL.test(ascii)) return undefined;
  return Number(ascii);
}

/** format(x, ".1f"): round-half-even on the exact binary value, "inf"/"nan", signed zero. */
export function pyFixed1(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x < 0 ? "-inf" : "inf";
  const negative = x < 0 || Object.is(x, -0);
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, Math.abs(x));
  const bits = view.getBigUint64(0);
  const exponentBits = Number((bits >> 52n) & 0x7ffn);
  let mantissa = bits & ((1n << 52n) - 1n);
  let exponent: number;
  if (exponentBits === 0) exponent = -1074;
  else {
    mantissa |= 1n << 52n;
    exponent = exponentBits - 1075;
  }
  // tenths = round_half_even(|x| * 10), computed exactly.
  let tenths: bigint;
  if (exponent >= 0) tenths = mantissa * 10n * (1n << BigInt(exponent));
  else {
    const numerator = mantissa * 10n;
    const denominator = 1n << BigInt(-exponent);
    tenths = numerator / denominator;
    const twice = (numerator % denominator) * 2n;
    if (twice > denominator || (twice === denominator && tenths % 2n === 1n)) tenths++;
  }
  return `${negative ? "-" : ""}${tenths / 10n}.${tenths % 10n}`;
}

/**
 * sorted() for fewer than 64 items is CPython's count_run + binary insertion sort, driven
 * only by `lessThan`. Reproducing it keeps the order identical even when the comparison is
 * not a total order (NaN hours); for a consistent comparison any stable sort agrees.
 */
export function pySorted<T>(items: readonly T[], lessThan: (a: T, b: T) => boolean): T[] {
  const a = [...items];
  const n = a.length;
  if (n < 2) return a;
  if (n >= 64) return a.sort((x, y) => (lessThan(x, y) ? -1 : lessThan(y, x) ? 1 : 0));
  const reverse = (lo: number, hi: number) => {
    for (hi--; lo < hi; lo++, hi--) [a[lo], a[hi]] = [a[hi], a[lo]];
  };
  // count_run (CPython 3.13+)
  let run = 1;
  while (run < n && !lessThan(a[run], a[run - 1])) run++;
  if (run < n) {
    let descending = true;
    if (run > 1) {
      if (lessThan(a[0], a[run - 1])) descending = false;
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
        if (lessThan(a[run], a[run - 1])) reverseLastNeq();
        else if (lessThan(a[run - 1], a[run])) break;
        else neq++;
      }
      reverseLastNeq();
      reverse(0, run);
      while (run < n && !lessThan(a[run], a[run - 1])) run++;
    }
  }
  // binarysort
  for (let start = run; start < n; start++) {
    const pivot = a[start];
    let lo = 0;
    let hi = start;
    while (lo < hi) {
      const mid = lo + ((hi - lo) >> 1);
      if (lessThan(pivot, a[mid])) hi = mid;
      else lo = mid + 1;
    }
    a.copyWithin(lo + 1, lo, start);
    a[lo] = pivot;
  }
  return a;
}

// ---- datetime.date ----

const DAYS_BEFORE_MONTH = [0, 0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
const isLeap = (y: number) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
const daysInMonth = (y: number, m: number) =>
  m === 2 && isLeap(y) ? 29 : [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m];

/** date.toordinal(): 0001-01-01 is day 1. */
function ymdToOrdinal(y: number, m: number, d: number): number {
  const y1 = y - 1;
  return y1 * 365 + Math.floor(y1 / 4) - Math.floor(y1 / 100) + Math.floor(y1 / 400) +
    DAYS_BEFORE_MONTH[m] + (m > 2 && isLeap(y) ? 1 : 0) + d;
}

function isoWeek1Monday(year: number): number {
  const firstDay = ymdToOrdinal(year, 1, 1);
  const firstWeekday = (firstDay + 6) % 7;
  return firstDay - firstWeekday + (firstWeekday > 3 ? 7 : 0);
}

const ORDINAL_1970 = ymdToOrdinal(1970, 1, 1);
const MAX_ORDINAL = ymdToOrdinal(9999, 12, 31);

const digits = (text: string, from: number, count: number): number | undefined => {
  const part = text.slice(from, from + count);
  return part.length === count && /^[0-9]+$/.test(part) ? Number(part) : undefined;
};

/** date.fromisoformat(): returns the ordinal, or undefined where Python raises ValueError. */
export function pyDateFromIso(text: string): number | undefined {
  if (![7, 8, 10].includes(text.length) || !/^[\x00-\x7f]*$/.test(text)) return undefined;
  const year = digits(text, 0, 4);
  if (year === undefined) return undefined;
  let p = 4;
  const separated = text[p] === "-";
  if (separated) p++;
  if (text[p] === "W") {
    p++;
    const week = digits(text, p, 2);
    if (week === undefined) return undefined;
    p += 2;
    let day = 1;
    if (p < text.length) {
      if (separated) {
        if (text[p] !== "-") return undefined;
        p++;
      }
      const parsed = digits(text, p, 1);
      if (parsed === undefined) return undefined;
      day = parsed;
      p++;
    }
    // As below, CPython ignores leftover characters ("2026W0112x" is week 1, day 1).
    if (year < 1) return undefined;
    if (week < 1 || week > 53) return undefined;
    if (week === 53) {
      const jan1Weekday = (ymdToOrdinal(year, 1, 1) + 6) % 7;
      if (!(jan1Weekday === 3 || (jan1Weekday === 2 && isLeap(year)))) return undefined;
    }
    if (day < 1 || day > 7) return undefined;
    const ordinal = isoWeek1Monday(year) + (week - 1) * 7 + (day - 1);
    return ordinal >= 1 && ordinal <= MAX_ORDINAL ? ordinal : undefined;
  }
  const month = digits(text, p, 2);
  if (month === undefined) return undefined;
  p += 2;
  if (separated) {
    if (text[p] !== "-") return undefined;
    p++;
  }
  const day = digits(text, p, 2);
  if (day === undefined) return undefined;
  // CPython does not check for leftover characters here: "2026010599" parses as 2026-01-05.
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return undefined;
  return ymdToOrdinal(year, month, day);
}

export const ordinalToDate = (ordinal: number): Date => new Date((ordinal - ORDINAL_1970) * 86_400_000);
export const dateToOrdinal = (day: Date): number => Math.round(day.getTime() / 86_400_000) + ORDINAL_1970;

/** date.isocalendar().week */
export function isoWeekOf(ordinal: number): number {
  let year = ordinalToDate(ordinal).getUTCFullYear();
  let week = Math.floor((ordinal - isoWeek1Monday(year)) / 7);
  if (week < 0) {
    year--;
    week = Math.floor((ordinal - isoWeek1Monday(year)) / 7);
  } else if (week >= 52 && ordinal >= isoWeek1Monday(year + 1)) {
    week = 0;
  }
  return week + 1;
}
