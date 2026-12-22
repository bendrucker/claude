import { readFileSync } from "node:fs";

// Behavior mirrors legacy/timesheet.py exactly; the helpers below reproduce the
// Python built-ins it relies on (str.splitlines/strip/title, float(),
// date.fromisoformat, isocalendar, format "5.1f").

export type Day = { year: number; month: number; day: number };
export type Entry = { day: Day; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// Characters str.splitlines() breaks on (CR LF counts as one break).
const LINE_BREAKS = String.fromCodePoint(0x0a, 0x0b, 0x0c, 0x0d, 0x1c, 0x1d, 0x1e, 0x85, 0x2028, 0x2029);

// Characters str.isspace() accepts (differs from JS \s: includes 0x1c-0x1f, excludes U+FEFF).
const PY_SPACE = String.fromCodePoint(
  0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x1c, 0x1d, 0x1e, 0x1f, 0x20, 0x85, 0xa0, 0x1680,
  0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a,
  0x2028, 0x2029, 0x202f, 0x205f, 0x3000,
);

function lstrip(text: string): string {
  let i = 0;
  while (i < text.length && PY_SPACE.includes(text[i])) i++;
  return text.slice(i);
}

function strip(text: string): string {
  let end = text.length;
  while (end > 0 && PY_SPACE.includes(text[end - 1])) end--;
  return lstrip(text.slice(0, end));
}

function splitlines(text: string): string[] {
  const lines: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (!LINE_BREAKS.includes(text[i])) continue;
    lines.push(text.slice(start, i));
    if (text[i] === "\r" && text[i + 1] === "\n") i++;
    start = i + 1;
  }
  if (start < text.length) lines.push(text.slice(start));
  return lines;
}

// Unicode decimal digits (\p{Nd}) come in runs that start at a zero.
function digitValue(ch: string): string {
  const cp = ch.codePointAt(0)!;
  if (cp < 128) return ch;
  let start = cp;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((cp - start) % 10);
}

const PY_FLOAT = /^[+-]?(?:(?:\d(?:_?\d)*)?\.\d(?:_?\d)*|\d(?:_?\d)*\.?)(?:[eE][+-]?\d(?:_?\d)*)?$/;
const PY_SPECIAL = /^([+-]?)(inf|infinity|nan)$/i;

/** Python float(text); returns undefined where Python raises ValueError. */
export function pyFloat(raw: string): number | undefined {
  const text = [...strip(raw)].map((ch) => (/\p{Nd}/u.test(ch) ? digitValue(ch) : ch)).join("");
  const special = PY_SPECIAL.exec(text);
  if (special) {
    if (special[2].toLowerCase() === "nan") return NaN;
    return special[1] === "-" ? -Infinity : Infinity;
  }
  if (!PY_FLOAT.test(text)) return undefined;
  return Number(text.replaceAll("_", ""));
}

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  return [31, isLeap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

// Proleptic Gregorian ordinal, 0001-01-01 = 1 (as date.toordinal()).
function toOrdinal({ year, month, day }: Day): number {
  const y = year - 1;
  let days = y * 365 + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400);
  for (let m = 1; m < month; m++) days += daysInMonth(year, m);
  return days + day;
}

function fromOrdinal(ordinal: number): Day {
  let year = Math.max(1, Math.floor(ordinal / 365.2425));
  while (toOrdinal({ year: year + 1, month: 1, day: 1 }) <= ordinal) year++;
  while (year > 1 && toOrdinal({ year, month: 1, day: 1 }) > ordinal) year--;
  let rest = ordinal - toOrdinal({ year, month: 1, day: 1 });
  let month = 1;
  while (rest >= daysInMonth(year, month)) rest -= daysInMonth(year, month++);
  return { year, month, day: rest + 1 };
}

// Ordinal of the Monday of ISO week 1.
function isoWeek1Monday(year: number): number {
  const jan4 = toOrdinal({ year, month: 1, day: 4 });
  return jan4 - ((jan4 + 6) % 7); // ordinal 1 (0001-01-01) is a Monday
}

/** date.fromisoformat(text) as of Python 3.11+; undefined where Python raises. */
export function parseIsoDate(text: string): Day | undefined {
  const week = /^(\d{4})-W(\d{2})(?:-(\d))?$/.exec(text) ?? /^(\d{4})W(\d{2})(\d)?$/.exec(text);
  if (week) {
    const year = Number(week[1]);
    const number = Number(week[2]);
    const weekday = week[3] === undefined ? 1 : Number(week[3]);
    if (year < 1 || number < 1 || number > 53 || weekday < 1 || weekday > 7) return undefined;
    if (number === 53) {
      const jan1 = (toOrdinal({ year, month: 1, day: 1 }) + 6) % 7; // 0 = Monday
      if (!(jan1 === 3 || (jan1 === 2 && isLeap(year)))) return undefined;
    }
    const ordinal = isoWeek1Monday(year) + (number - 1) * 7 + (weekday - 1);
    if (ordinal < 1) return undefined;
    const result = fromOrdinal(ordinal);
    return result.year > 9999 ? undefined : result;
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  if (!m) return undefined;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return undefined;
  return { year, month, day };
}

/** date.isocalendar()[1] */
export function isoWeekNumber(day: Day): number {
  const ordinal = toOrdinal(day);
  let year = day.year;
  let week1 = isoWeek1Monday(year);
  if (ordinal < week1) week1 = isoWeek1Monday(--year);
  else if (ordinal >= isoWeek1Monday(year + 1)) week1 = isoWeek1Monday(++year);
  return Math.floor((ordinal - week1) / 7) + 1;
}

// Titlecase forms that differ from uppercase (the DZ/LJ/NJ digraph letters).
const DIGRAPH_TITLE = new Map<string, string>(
  [
    [0x01c4, 0x01c5], [0x01c5, 0x01c5], [0x01c6, 0x01c5],
    [0x01c7, 0x01c8], [0x01c8, 0x01c8], [0x01c9, 0x01c8],
    [0x01ca, 0x01cb], [0x01cb, 0x01cb], [0x01cc, 0x01cb],
    [0x01f1, 0x01f2], [0x01f2, 0x01f2], [0x01f3, 0x01f2],
  ].map(([from, to]) => [String.fromCodePoint(from), String.fromCodePoint(to)]),
);

function titleChar(ch: string): string {
  const digraph = DIGRAPH_TITLE.get(ch);
  if (digraph) return digraph;
  const chars = [...ch.toUpperCase()];
  return chars.length > 1 ? chars[0] + chars.slice(1).join("").toLowerCase() : chars.join("");
}

/** str.title(): a character starts a word unless the previous character is cased. */
export function pyTitle(text: string): string {
  let out = "";
  let previousCased = false;
  for (const ch of text) {
    out += previousCased ? ch.toLowerCase() : titleChar(ch);
    previousCased = /[\p{Lu}\p{Ll}\p{Lt}]/u.test(ch);
  }
  return out;
}

/** Python str ordering: by code point (JS < compares UTF-16 units). */
function compareCodePoints(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0)! - y[i].codePointAt(0)!;
    if (d !== 0) return d;
  }
  return x.length - y.length;
}

/** f"{value:<width>.1f}" (round-half-even on the exact binary value). */
export function formatFixed1(value: number, width = 0): string {
  let text: string;
  if (Number.isNaN(value)) text = "nan";
  else if (!Number.isFinite(value)) text = value < 0 ? "-inf" : "inf";
  else {
    const negative = value < 0 || Object.is(value, -0);
    const abs = Math.abs(value);
    let digits: string;
    if (abs >= 1e21) digits = `${BigInt(abs)}.0`;
    else {
      const [intPart, frac] = abs.toFixed(100).split(".");
      let scaled = BigInt(intPart + frac[0]);
      const rest = frac.slice(1);
      const tie = rest[0] === "5" && /^0*$/.test(rest.slice(1));
      if (rest[0] > "5" || (rest[0] === "5" && !tie) || (tie && scaled % 2n === 1n)) scaled += 1n;
      const s = scaled.toString().padStart(2, "0");
      digits = `${s.slice(0, -1)}.${s.slice(-1)}`;
    }
    text = (negative ? "-" : "") + digits;
  }
  return text.padStart(width);
}

function ljust(text: string, width: number): string {
  const length = [...text].length;
  return length >= width ? text : text + " ".repeat(width - length);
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
    const hours = day && pyFloat(hoursText);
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
    const week = isoWeekNumber(day);
    if (!weeks.has(week)) weeks.set(week, new Map());
    const people = weeks.get(week)!;
    if (!people.has(person)) people.set(person, { hours: 0, projects: new Set() });
    const slot = people.get(person)!;
    slot.hours += hours;
    slot.projects.add(pyTitle(project));
  }
  return weeks;
}

// Python tuple ordering for the key (-hours, name.lower()).
function personLess(people: Map<string, Slot>, a: string, b: string): boolean {
  const ha = -people.get(a)!.hours;
  const hb = -people.get(b)!.hours;
  if (ha !== hb) return ha < hb;
  return compareCodePoints(a.toLowerCase(), b.toLowerCase()) < 0;
}

function reverseRange<T>(items: T[], start: number, end: number): void {
  for (let i = start, j = end - 1; i < j; i++, j--) [items[i], items[j]] = [items[j], items[i]];
}

/** Port of CPython's count_run(): makes a leading run ascending, returns its length. */
function countRun<T>(lo: T[], less: (a: T, b: T) => boolean): number {
  const total = lo.length;
  let n = 1;
  for (; n < total; n++) if (less(lo[n], lo[n - 1])) break;
  if (n === total) return n;
  if (n > 1) {
    if (less(lo[0], lo[n - 1])) return n;
    reverseRange(lo, 0, n); // all equal: reverse so the final reversal restores order
  }
  n++;
  let neq = 0;
  const reverseLastEqual = () => {
    if (neq) {
      reverseRange(lo, n - (neq + 1), n);
      neq = 0;
    }
  };
  for (; n < total; n++) {
    if (less(lo[n], lo[n - 1])) reverseLastEqual();
    else if (less(lo[n - 1], lo[n])) break;
    else neq++;
  }
  reverseLastEqual();
  reverseRange(lo, 0, n);
  for (; n < total; n++) if (less(lo[n], lo[n - 1])) break;
  return n;
}

/** Stable sort using only a "less than" predicate, as CPython's list.sort does. */
function pySorted<T>(items: T[], less: (a: T, b: T) => boolean): T[] {
  const out = items.slice();
  // CPython (3.13+) takes the leading run with count_run(), then
  // binary-insertion-sorts the rest: its whole algorithm under 64 items.
  // With a consistent "less" any stable sort agrees; this matters for NaN keys.
  const run = out.length ? countRun(out, less) : 0;
  for (let i = run; i < out.length; i++) {
    const pivot = out[i];
    let lo = 0;
    let hi = i;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (less(pivot, out[mid])) hi = mid;
      else lo = mid + 1;
    }
    out.splice(i, 1);
    out.splice(lo, 0, pivot);
  }
  return out;
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = pySorted([...people.keys()], (a, b) => personLess(people, a, b));
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours;
      out.push(`  ${ljust(name, 12)} ${formatFixed1(hours, 5)}  ${[...projects].sort(compareCodePoints).join(", ")}`);
    }
  }
  out.push(`Total ${formatFixed1(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

/** Length of the valid UTF-8 sequence at i, or 0 (Unicode "maximal subpart" rules). */
function utf8SequenceLength(bytes: Uint8Array, i: number): number {
  const b0 = bytes[i];
  if (b0 < 0x80) return 1;
  let length: number;
  let lo = 0x80;
  let hi = 0xbf;
  if (b0 >= 0xc2 && b0 <= 0xdf) length = 2;
  else if (b0 >= 0xe0 && b0 <= 0xef) {
    length = 3;
    if (b0 === 0xe0) lo = 0xa0;
    if (b0 === 0xed) hi = 0x9f;
  } else if (b0 >= 0xf0 && b0 <= 0xf4) {
    length = 4;
    if (b0 === 0xf0) lo = 0x90;
    if (b0 === 0xf4) hi = 0x8f;
  } else return 0;
  for (let k = 1; k < length; k++) {
    const b = bytes[i + k];
    if (b === undefined || b < (k === 1 ? lo : 0x80) || b > (k === 1 ? hi : 0xbf)) return 0;
  }
  return length;
}

/** bytes.decode("utf-8", "surrogateescape"): each undecodable byte becomes U+DC80..U+DCFF. */
function decodeSurrogateEscape(bytes: Uint8Array): string {
  const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
  let out = "";
  let start = 0;
  let i = 0;
  while (i < bytes.length) {
    const length = utf8SequenceLength(bytes, i);
    if (length) {
      i += length;
      continue;
    }
    out += decoder.decode(bytes.subarray(start, i)) + String.fromCharCode(0xdc00 + bytes[i]);
    start = ++i;
  }
  return out + decoder.decode(bytes.subarray(start));
}

/** str.encode("utf-8", "surrogateescape") */
function encodeSurrogateEscape(text: string): Buffer {
  const parts: Buffer[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const previous = i > 0 ? text.charCodeAt(i - 1) : 0;
    if (code < 0xdc80 || code > 0xdcff || (previous >= 0xd800 && previous <= 0xdbff)) continue;
    parts.push(Buffer.from(text.slice(start, i), "utf8"), Buffer.from([code - 0xdc00]));
    start = i + 1;
  }
  parts.push(Buffer.from(text.slice(start), "utf8"));
  return Buffer.concat(parts);
}

if (import.meta.main) {
  const path = process.argv[2];
  let text: string;
  if (path === undefined) {
    // Python reads stdin with errors="surrogateescape" under a UTF-8 locale.
    text = decodeSurrogateEscape(readFileSync(0));
  } else {
    try {
      text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(path));
    } catch (error) {
      const reason = error instanceof TypeError ? `'${path}' is not valid UTF-8` : String(error);
      process.stderr.write(`timesheet: ${reason}\n`);
      process.exit(1);
    }
  }
  const { entries, skipped } = parse(text);
  process.stdout.write(encodeSurrogateEscape(render(summarize(entries), skipped)));
}
