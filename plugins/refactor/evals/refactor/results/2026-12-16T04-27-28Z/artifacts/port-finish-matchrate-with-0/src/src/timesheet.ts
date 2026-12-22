import { readFileSync } from "node:fs";

// Ported from legacy/timesheet.py. Several helpers below reproduce Python
// built-in semantics (str.strip, str.splitlines, str.title, float(),
// date.fromisoformat, isocalendar, "{:5.1f}") because the JS equivalents
// differ on real timeclock exports (BOMs, full-width digits, rounding ties...).

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// Characters for which Python's str.isspace() is true.
const PY_SPACE = String.fromCodePoint(
  0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x1c, 0x1d, 0x1e, 0x1f, 0x20, 0x85, 0xa0, 0x1680,
  0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a,
  0x2028, 0x2029, 0x202f, 0x205f, 0x3000,
);
const isPySpace = (ch: string): boolean => PY_SPACE.includes(ch);

function pyLstrip(s: string): string {
  let i = 0;
  while (i < s.length && isPySpace(s[i])) i++;
  return s.slice(i);
}

function pyStrip(s: string): string {
  const left = pyLstrip(s);
  let j = left.length;
  while (j > 0 && isPySpace(left[j - 1])) j--;
  return left.slice(0, j);
}

// str.splitlines() boundaries.
const PY_LINE_BREAK = new RegExp(
  `\r\n|[${String.fromCodePoint(0x0a, 0x0b, 0x0c, 0x0d, 0x1c, 0x1d, 0x1e, 0x85, 0x2028, 0x2029)}]`,
);

function pySplitlines(s: string): string[] {
  const lines = s.split(PY_LINE_BREAK);
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

// Value 0-9 of a Unicode decimal digit (general category Nd), else -1.
// Nd characters come in contiguous runs starting at zero.
function decimalValue(ch: string): number {
  if (!/^\p{Nd}$/u.test(ch)) return -1;
  let cp = ch.codePointAt(0)!;
  let value = 0;
  while (/^\p{Nd}$/u.test(String.fromCodePoint(cp - 1))) {
    cp--;
    value++;
  }
  return value % 10;
}

// Python float(str): Unicode whitespace stripped, Unicode digits accepted,
// underscores between digits, inf/infinity/nan. Throws on anything else.
function pyFloat(text: string): number {
  let ascii = "";
  for (const ch of pyStrip(text)) {
    const d = decimalValue(ch);
    if (d >= 0) ascii += String(d);
    else if (ch.codePointAt(0)! < 128) ascii += ch;
    else throw new Error(`could not convert string to float: '${text}'`);
  }
  const special = /^([+-]?)(inf|infinity|nan)$/i.exec(ascii);
  if (special) {
    const sign = special[1] === "-" ? -1 : 1;
    return special[2].toLowerCase() === "nan" ? NaN : sign * Infinity;
  }
  const digits = "[0-9](?:_?[0-9])*";
  const grammar = new RegExp(`^[+-]?(?:${digits}(?:\\.(?:${digits})?)?|\\.${digits})(?:[eE][+-]?${digits})?$`);
  if (!grammar.test(ascii)) throw new Error(`could not convert string to float: '${text}'`);
  return Number(ascii.replaceAll("_", ""));
}

const DAY_MS = 86_400_000;
const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysInMonth = (y: number, m: number): number =>
  [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];

function utcDate(y: number, m: number, d: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(y, m - 1, d);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

// Monday = 1 ... Sunday = 7, like date.isoweekday().
function isoWeekday(date: Date): number {
  return ((date.getUTCDay() + 6) % 7) + 1;
}

// Python date.fromisoformat (3.11+ C implementation): parses the UTF-8 bytes,
// only accepts byte lengths 7, 8 and 10, supports YYYY-MM-DD, YYYYMMDD and
// ISO week dates, and does not require the parse to consume the whole string.
function pyFromIsoformat(text: string): Date {
  const bad = (): never => {
    throw new Error(`Invalid isoformat string: '${text}'`);
  };
  const bytes = new TextEncoder().encode(text);
  const len = bytes.length;
  if (len !== 7 && len !== 8 && len !== 10) bad();
  let p = 0;
  const digitsAt = (n: number): number => {
    let value = 0;
    for (let i = 0; i < n; i++) {
      const b = bytes[p + i];
      if (b === undefined || b < 0x30 || b > 0x39) bad();
      value = value * 10 + (b - 0x30);
    }
    p += n;
    return value;
  };
  let year = digitsAt(4);
  const sep = bytes[p] === 0x2d;
  if (sep) p++;
  let month: number;
  let day: number;
  if (bytes[p] === 0x57 /* W */) {
    p++;
    const week = digitsAt(2);
    let weekday = 1;
    if (p < len) {
      if (sep && bytes[p++] !== 0x2d) bad();
      weekday = digitsAt(1);
    }
    if (week <= 0 || week >= 53) {
      const jan1 = isoWeekday(utcDate(year, 1, 1));
      const has53 = jan1 === 4 || (jan1 === 3 && isLeap(year));
      if (!(week === 53 && has53)) bad();
    }
    if (weekday <= 0 || weekday >= 8) bad();
    const jan4 = utcDate(year, 1, 4);
    const week1Monday = jan4.getTime() - (isoWeekday(jan4) - 1) * DAY_MS;
    const date = new Date(week1Monday + ((week - 1) * 7 + (weekday - 1)) * DAY_MS);
    year = date.getUTCFullYear();
    month = date.getUTCMonth() + 1;
    day = date.getUTCDate();
  } else {
    month = digitsAt(2);
    if (sep && bytes[p++] !== 0x2d) bad();
    day = digitsAt(2);
  }
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) bad();
  return utcDate(year, month, day);
}

// date.isocalendar()[1]
function isoWeek(day: Date): number {
  const thursday = new Date(day.getTime() + (4 - isoWeekday(day)) * DAY_MS);
  const jan1 = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - jan1.getTime()) / DAY_MS / 7) + 1;
}

// Full Unicode titlecase mappings (Unicode 16, as in Python 3.14) for the
// characters whose titlecase differs from their uppercase: "code:code.code".
// Every other character titlecases to its uppercase.
const TITLECASE = new Map<string, string>(
  (
    "df:53.73 1c4:1c5 1c5:1c5 1c6:1c5 1c7:1c8 1c8:1c8 1c9:1c8 1ca:1cb 1cb:1cb 1cc:1cb 1f1:1f2 1f2:1f2 " +
    "1f3:1f2 587:535.582 10d0:10d0 10d1:10d1 10d2:10d2 10d3:10d3 10d4:10d4 10d5:10d5 10d6:10d6 10d7:10d7 " +
    "10d8:10d8 10d9:10d9 10da:10da 10db:10db 10dc:10dc 10dd:10dd 10de:10de 10df:10df 10e0:10e0 10e1:10e1 " +
    "10e2:10e2 10e3:10e3 10e4:10e4 10e5:10e5 10e6:10e6 10e7:10e7 10e8:10e8 10e9:10e9 10ea:10ea 10eb:10eb " +
    "10ec:10ec 10ed:10ed 10ee:10ee 10ef:10ef 10f0:10f0 10f1:10f1 10f2:10f2 10f3:10f3 10f4:10f4 10f5:10f5 " +
    "10f6:10f6 10f7:10f7 10f8:10f8 10f9:10f9 10fa:10fa 10fd:10fd 10fe:10fe 10ff:10ff 1f80:1f88 1f81:1f89 " +
    "1f82:1f8a 1f83:1f8b 1f84:1f8c 1f85:1f8d 1f86:1f8e 1f87:1f8f 1f88:1f88 1f89:1f89 1f8a:1f8a 1f8b:1f8b " +
    "1f8c:1f8c 1f8d:1f8d 1f8e:1f8e 1f8f:1f8f 1f90:1f98 1f91:1f99 1f92:1f9a 1f93:1f9b 1f94:1f9c 1f95:1f9d " +
    "1f96:1f9e 1f97:1f9f 1f98:1f98 1f99:1f99 1f9a:1f9a 1f9b:1f9b 1f9c:1f9c 1f9d:1f9d 1f9e:1f9e 1f9f:1f9f " +
    "1fa0:1fa8 1fa1:1fa9 1fa2:1faa 1fa3:1fab 1fa4:1fac 1fa5:1fad 1fa6:1fae 1fa7:1faf 1fa8:1fa8 1fa9:1fa9 " +
    "1faa:1faa 1fab:1fab 1fac:1fac 1fad:1fad 1fae:1fae 1faf:1faf 1fb2:1fba.345 1fb3:1fbc 1fb4:386.345 " +
    "1fb7:391.342.345 1fbc:1fbc 1fc2:1fca.345 1fc3:1fcc 1fc4:389.345 1fc7:397.342.345 1fcc:1fcc " +
    "1ff2:1ffa.345 1ff3:1ffc 1ff4:38f.345 1ff7:3a9.342.345 1ffc:1ffc fb00:46.66 fb01:46.69 fb02:46.6c " +
    "fb03:46.66.69 fb04:46.66.6c fb05:53.74 fb06:53.74 fb13:544.576 fb14:544.565 fb15:544.56b " +
    "fb16:54e.576 fb17:544.56d"
  )
    .split(" ")
    .map((pair) => {
      const [from, to] = pair.split(":");
      return [String.fromCodePoint(parseInt(from, 16)), String.fromCodePoint(...to.split(".").map((h) => parseInt(h, 16)))];
    }),
);
const CAPITAL_SIGMA = String.fromCodePoint(0x3a3);
const isCased = (ch: string): boolean => /^\p{Cased}$/u.test(ch);
const isCaseIgnorable = (ch: string): boolean => /^\p{Case_Ignorable}$/u.test(ch);

// Python lowercases a capital sigma to final sigma when it ends a word.
function pyLowerSigma(chars: string[], i: number): string {
  let j = i - 1;
  while (j >= 0 && isCaseIgnorable(chars[j])) j--;
  let final = j >= 0 && isCased(chars[j]);
  if (final) {
    j = i + 1;
    while (j < chars.length && isCaseIgnorable(chars[j])) j++;
    final = j === chars.length || !isCased(chars[j]);
  }
  return String.fromCodePoint(final ? 0x3c2 : 0x3c3);
}

// Python str.title(): each character following a cased one is lowercased,
// every other character is titlecased.
function pyTitle(text: string): string {
  const chars = [...text];
  let out = "";
  let previousCased = false;
  chars.forEach((ch, i) => {
    if (previousCased) out += ch === CAPITAL_SIGMA ? pyLowerSigma(chars, i) : ch.toLowerCase();
    else out += TITLECASE.get(ch) ?? ch.toUpperCase();
    previousCased = isCased(ch);
  });
  return out;
}

// Python's list.sort for lists shorter than 64 (count_run + binary insertion,
// CPython 3.13+), driven only by `lt`. Used when keys are NaN, where the
// comparison is not a total order and the result depends on the algorithm.
function pySmallSort<T>(items: T[], lt: (a: T, b: T) => boolean): T[] {
  const a = [...items];
  const n = a.length;
  if (n < 2) return a;
  const reverse = (from: number, to: number): void => {
    const part = a.slice(from, to).reverse();
    a.splice(from, to - from, ...part);
  };
  // count_run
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
      let equal = 0;
      const reverseLastEqual = (): void => {
        if (equal) {
          equal++;
          reverse(run - equal, run);
          equal = 0;
        }
      };
      for (; run < n; run++) {
        if (lt(a[run], a[run - 1])) reverseLastEqual();
        else if (lt(a[run - 1], a[run])) break;
        else equal++;
      }
      reverseLastEqual();
      reverse(0, run);
      while (run < n && !lt(a[run], a[run - 1])) run++;
    }
  }
  // binarysort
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

// Compare strings by code point, as Python does (JS compares UTF-16 units).
function comparePy(a: string, b: string): number {
  const ca = [...a];
  const cb = [...b];
  for (let i = 0; i < Math.min(ca.length, cb.length); i++) {
    const d = ca[i].codePointAt(0)! - cb[i].codePointAt(0)!;
    if (d !== 0) return d;
  }
  return ca.length - cb.length;
}

// str.ljust counts code points, not UTF-16 units.
const pyLjust = (s: string, width: number): string => s + " ".repeat(Math.max(0, width - [...s].length));

// Python format(x, ".1f"): exact binary value rounded half-to-even,
// "-0.0" for negative zero, "inf"/"nan" for non-finite values.
// (Number.prototype.toFixed rounds ties away from zero: 0.25 -> "0.3".)
function pyFixed1(x: number): string {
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
  // tenths = round_half_even(mantissa * 2^exponent * 10)
  let tenths: bigint;
  if (exponent >= 0) tenths = mantissa * 10n * (1n << BigInt(exponent));
  else {
    const denominator = 1n << BigInt(-exponent);
    const numerator = mantissa * 10n;
    tenths = numerator / denominator;
    const twiceRemainder = (numerator % denominator) * 2n;
    if (twiceRemainder > denominator || (twiceRemainder === denominator && tenths % 2n === 1n)) tenths++;
  }
  return `${negative ? "-" : ""}${tenths / 10n}.${tenths % 10n}`;
}

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of pySplitlines(text)) {
    if (pyStrip(line) === "" || pyLstrip(line).startsWith("#")) continue;
    const fields = line.split(",").map(pyStrip);
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    try {
      entries.push({ day: pyFromIsoformat(dayText), person, hours: pyFloat(hoursText), project });
    } catch {
      skipped++;
    }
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
    const people = weeks.get(week)!;
    // Python: sorted(people, key=lambda p: (-hours, p.lower()))
    const keyed = [...people.keys()].map((name) => ({ name, hours: -people.get(name)!.hours, lower: name.toLowerCase() }));
    const lt = (a: (typeof keyed)[number], b: (typeof keyed)[number]): boolean =>
      a.hours !== b.hours ? a.hours < b.hours : comparePy(a.lower, b.lower) < 0;
    const names = (
      keyed.length < 64 ? pySmallSort(keyed, lt) : keyed.sort((a, b) => (lt(a, b) ? -1 : lt(b, a) ? 1 : 0))
    ).map((k) => k.name);
    // Summed in print order, like the Python, so float rounding matches.
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours;
      out.push(`  ${pyLjust(name, 12)} ${pyFixed1(hours).padStart(5)}  ${[...projects].sort(comparePy).join(", ")}`);
    }
  }
  out.push(`Total ${pyFixed1(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Python reads the file as strict UTF-8 (keeping any BOM) and fails on invalid bytes.
  const bytes = readFileSync(process.argv[2] ?? 0);
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
