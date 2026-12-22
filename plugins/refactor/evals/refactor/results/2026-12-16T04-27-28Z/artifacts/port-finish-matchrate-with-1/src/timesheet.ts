import { readFileSync } from "node:fs";

// Port of legacy/timesheet.py. The helpers below reproduce the Python builtins
// the original relied on (str.splitlines/strip/title, float(), date.fromisoformat,
// date.isocalendar, and "{:.1f}" formatting) so the nightly output is unchanged.

export type Day = { year: number; month: number; day: number; ordinal: number };
export type Entry = { day: Day; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// --- str.splitlines / str.strip -----------------------------------------------

// The characters for which Python's str.isspace() is true. Unlike JS \s this
// includes \x1c-\x1f and \x85 and excludes the byte order mark U+FEFF.
const PY_WHITESPACE = "\\t\\n\\v\\f\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const LEADING_SPACE = new RegExp(`^[${PY_WHITESPACE}]+`);
const TRAILING_SPACE = new RegExp(`[${PY_WHITESPACE}]+$`);
// Python's str.splitlines() boundaries.
const PY_LINE_BREAK = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c\\x1d\\x1e\\x85\\u2028\\u2029]");

const lstrip = (text: string): string => text.replace(LEADING_SPACE, "");
const strip = (text: string): string => lstrip(text).replace(TRAILING_SPACE, "");

// --- float() --------------------------------------------------------------------

const UNICODE_DIGIT = /\p{Nd}/u;
const FLOAT_SYNTAX =
  /^[+-]?(?:inf|infinity|nan|(?:\d(?:_?\d)*(?:\.(?:\d(?:_?\d)*)?)?|\.\d(?:_?\d)*)(?:e[+-]?\d(?:_?\d)*)?)$/i;

/** Map any Unicode decimal digit to its ASCII digit, as float() does. */
function asciiDigits(text: string): string {
  let out = "";
  for (const ch of text) {
    if ((ch >= "0" && ch <= "9") || !UNICODE_DIGIT.test(ch)) {
      out += ch;
      continue;
    }
    // Decimal digits come in contiguous runs of ten starting at zero.
    const code = ch.codePointAt(0)!;
    let zero = code;
    while (UNICODE_DIGIT.test(String.fromCodePoint(zero - 1))) zero--;
    out += String((code - zero) % 10);
  }
  return out;
}

export function parseFloatPy(text: string): number | undefined {
  const body = asciiDigits(strip(text));
  if (!FLOAT_SYNTAX.test(body)) return undefined;
  const lower = body.toLowerCase().replace(/_/g, "");
  const bare = lower.replace(/^[+-]/, "");
  if (bare === "nan") return NaN;
  if (bare === "inf" || bare === "infinity") return lower.startsWith("-") ? -Infinity : Infinity;
  return Number(lower);
}

// --- date.fromisoformat / date.isocalendar --------------------------------------

const MAX_ORDINAL = 3_652_059; // date(9999, 12, 31).toordinal()
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const isLeap = (y: number): boolean => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
const daysInMonth = (y: number, m: number): number => (m === 2 && isLeap(y) ? 29 : DAYS_IN_MONTH[m - 1]);
const daysBeforeYear = (y: number): number => {
  const p = y - 1;
  return p * 365 + Math.floor(p / 4) - Math.floor(p / 100) + Math.floor(p / 400);
};
function toOrdinal(y: number, m: number, d: number): number {
  let days = daysBeforeYear(y) + d;
  for (let i = 1; i < m; i++) days += daysInMonth(y, i);
  return days;
}

function fromOrdinal(ordinal: number): Day {
  let year = Math.max(1, Math.floor(ordinal / 365.2425));
  while (daysBeforeYear(year + 1) < ordinal) year++;
  while (year > 1 && daysBeforeYear(year) >= ordinal) year--;
  let rest = ordinal - daysBeforeYear(year);
  let month = 1;
  while (rest > daysInMonth(year, month)) rest -= daysInMonth(year, month++);
  return { year, month, day: rest, ordinal };
}

function week1Monday(year: number): number {
  const first = toOrdinal(year, 1, 1);
  const weekday = (first + 6) % 7; // Monday = 0
  return first - weekday + (weekday > 3 ? 7 : 0);
}

/** date.isocalendar()[1] */
export function isoWeek({ year, ordinal }: Day): number {
  let week = Math.floor((ordinal - week1Monday(year)) / 7);
  if (week < 0) week = Math.floor((ordinal - week1Monday(year - 1)) / 7);
  else if (week >= 52 && ordinal >= week1Monday(year + 1)) week = 0;
  return week + 1;
}

const asciiNumber = (text: string, width: number): number | undefined =>
  text.length === width && /^[0-9]+$/.test(text) ? Number(text) : undefined;

/** date.fromisoformat(): YYYY-MM-DD, YYYYMMDD, YYYY-Www[-D], YYYYWww[D]. */
export function parseIsoDate(text: string): Day | undefined {
  if (![7, 8, 10].includes(text.length)) return undefined;
  const year = asciiNumber(text.slice(0, 4), 4);
  if (year === undefined || year < 1) return undefined;
  const sep = text[4] === "-" ? 1 : 0;
  let pos = 4 + sep;

  if (text[pos] === "W") {
    pos += 1;
    const week = asciiNumber(text.slice(pos, pos + 2), 2);
    pos += 2;
    let weekday: number | undefined = 1;
    if (text.length > pos) {
      if ((text[pos] === "-") !== (sep === 1)) return undefined;
      pos += sep;
      weekday = asciiNumber(text.slice(pos, pos + 1), 1);
    }
    if (week === undefined || weekday === undefined) return undefined;
    const jan1Weekday = toOrdinal(year, 1, 1) % 7; // Monday = 1
    const longYear = jan1Weekday === 4 || (jan1Weekday === 3 && isLeap(year));
    if (week < 1 || week > (longYear ? 53 : 52) || weekday < 1 || weekday > 7) return undefined;
    const ordinal = week1Monday(year) + (week - 1) * 7 + (weekday - 1);
    if (ordinal < 1 || ordinal > MAX_ORDINAL) return undefined;
    return fromOrdinal(ordinal);
  }

  const month = asciiNumber(text.slice(pos, pos + 2), 2);
  pos += 2;
  if ((text[pos] === "-") !== (sep === 1)) return undefined;
  pos += sep;
  const day = asciiNumber(text.slice(pos, pos + 2), 2);
  if (month === undefined || day === undefined) return undefined;
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return undefined;
  return { year, month, day, ordinal: toOrdinal(year, month, day) };
}

// --- str.title --------------------------------------------------------------------

// Unicode "Cased", which is what Python's title() tracks between characters.
const CASED = /[\p{Lowercase}\p{Uppercase}\p{Lt}]/u;
// Digraphs (DZ, LJ, NJ, DZ-caron) whose titlecase form differs from both upper and lower.
const TITLECASE = new Map<number, string>(
  [
    [0x01c4, 0x01c5], [0x01c5, 0x01c5], [0x01c6, 0x01c5],
    [0x01c7, 0x01c8], [0x01c8, 0x01c8], [0x01c9, 0x01c8],
    [0x01ca, 0x01cb], [0x01cb, 0x01cb], [0x01cc, 0x01cb],
    [0x01f1, 0x01f2], [0x01f2, 0x01f2], [0x01f3, 0x01f2],
  ].map(([from, to]) => [from, String.fromCodePoint(to)]),
);

const CASE_IGNORABLE = /\p{Case_Ignorable}/u;
const CAPITAL_SIGMA = String.fromCodePoint(0x03a3);
const YPOGEGRAMMENI = String.fromCodePoint(0x0345); // combining iota subscript
const CAPITAL_IOTA = String.fromCodePoint(0x0399);

function titleChar(ch: string): string {
  const code = ch.codePointAt(0)!;
  const digraph = TITLECASE.get(code);
  if (digraph) return digraph;
  // Georgian Mkhedruli letters are their own titlecase form.
  if (code >= 0x10d0 && code <= 0x10ff && code !== 0x10fb && code !== 0x10fc) return ch;
  if (code === 0x0149) return "ʼN"; // n preceded by apostrophe
  const upper = ch.toUpperCase();
  // Greek with iota subscript titlecases to the subscript form, not a capital iota.
  // (SpecialCasing.txt; a single base letter takes the precomposed form.)
  if (upper.length > 1 && ch.normalize("NFD").includes(YPOGEGRAMMENI) && upper.endsWith(CAPITAL_IOTA)) {
    const base = upper.slice(0, -1);
    return [...base].length === 1 ? (base + YPOGEGRAMMENI).normalize("NFC") : base + YPOGEGRAMMENI;
  }
  // Other multi-character uppercase forms title as first letter + lowercase rest
  // (sharp s -> "Ss", the fi ligature -> "Fi").
  const [first, ...rest] = upper;
  return first + rest.join("").toLowerCase();
}

/** Capital sigma lowercases to final sigma at the end of a word, as str.lower() does. */
function lowerSigma(chars: string[], i: number): string {
  let j = i - 1;
  while (j >= 0 && CASE_IGNORABLE.test(chars[j])) j--;
  const afterCased = j >= 0 && CASED.test(chars[j]);
  let k = i + 1;
  while (k < chars.length && CASE_IGNORABLE.test(chars[k])) k++;
  const beforeCased = k < chars.length && CASED.test(chars[k]);
  return afterCased && !beforeCased ? "ς" : "σ";
}

export function titleCase(text: string): string {
  const chars = [...text];
  let out = "";
  let previousCased = false;
  chars.forEach((ch, i) => {
    if (!previousCased) out += titleChar(ch);
    else out += ch === CAPITAL_SIGMA ? lowerSigma(chars, i) : ch.toLowerCase();
    previousCased = CASED.test(ch);
  });
  return out;
}

// --- formatting and ordering --------------------------------------------------------

/** format(x, ".1f"): exact binary value, ties to even, signed zero, inf/nan. */
export function fixed1(x: number): string {
  if (Number.isNaN(x)) return "nan";
  const sign = x < 0 || Object.is(x, -0) ? "-" : "";
  const abs = Math.abs(x);
  if (abs === Infinity) return `${sign}inf`;
  if (abs >= 2 ** 53) return `${sign}${BigInt(abs)}.0`;
  // The only exact ties at one decimal are x.25 and x.75. toFixed rounds those
  // up; Python rounds half to even.
  if ((abs * 4) % 2 === 1) return `${sign}${Math.trunc(abs)}.${abs % 1 === 0.25 ? 2 : 8}`;
  return sign + abs.toFixed(1);
}

/** Python string ordering: by code point, not UTF-16 unit. */
function byCodePoint(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0)! - y[i].codePointAt(0)!;
    if (d !== 0) return d;
  }
  return x.length - y.length;
}

const codePoints = (text: string): number => [...text].length;
const ljust = (text: string, width: number): string => text + " ".repeat(Math.max(0, width - codePoints(text)));
const rjust = (text: string, width: number): string => " ".repeat(Math.max(0, width - codePoints(text))) + text;

// --- the summary --------------------------------------------------------------------

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of text.split(PY_LINE_BREAK)) {
    if (strip(line) === "" || lstrip(line).startsWith("#")) continue;
    const fields = line.split(",").map(strip);
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    const day = parseIsoDate(dayText);
    const hours = parseFloatPy(hoursText);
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
    slot.projects.add(titleCase(project));
  }
  return weeks;
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    // sorted(key=(-hours, name.lower())); Array.prototype.sort is stable like Python's.
    const names = [...people.keys()].sort((a, b) => {
      const ha = people.get(a)!.hours;
      const hb = people.get(b)!.hours;
      if (ha !== hb) return hb > ha ? 1 : -1;
      return byCodePoint(a.toLowerCase(), b.toLowerCase());
    });
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // summed in display order, as Python does
      out.push(`  ${ljust(name, 12)} ${rjust(fixed1(hours), 5)}  ${[...projects].sort(byCodePoint).join(", ")}`);
    }
  }
  out.push(`Total ${fixed1(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

// --- I/O ----------------------------------------------------------------------------

const UTF8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** UTF-8 decode with Python's "surrogateescape": each undecodable byte b becomes U+DC00+b. */
function decodeSurrogateEscape(bytes: Uint8Array): string {
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const lead = bytes[i];
    const width = lead < 0x80 ? 1 : lead >= 0xc2 && lead <= 0xdf ? 2 : lead >= 0xe0 && lead <= 0xef ? 3 : lead >= 0xf0 && lead <= 0xf4 ? 4 : 0;
    if (width > 0 && i + width <= bytes.length) {
      try {
        out += UTF8.decode(bytes.subarray(i, i + width));
        i += width;
        continue;
      } catch {
        // invalid sequence: escape the lead byte and resync on the next one
      }
    }
    out += String.fromCharCode(0xdc00 + lead);
    i += 1;
  }
  return out;
}

/** UTF-8 encode, turning U+DC80..U+DCFF back into the raw bytes they escaped. */
function encodeSurrogateEscape(text: string): Uint8Array {
  const chunks: Uint8Array[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit < 0xdc80 || unit > 0xdcff) continue;
    // The low half of a surrogate pair (an astral character) is not an escape.
    const previous = i > 0 ? text.charCodeAt(i - 1) : 0;
    if (previous >= 0xd800 && previous < 0xdc00) continue;
    chunks.push(Buffer.from(text.slice(start, i), "utf8"), Uint8Array.of(unit - 0xdc00));
    start = i + 1;
  }
  chunks.push(Buffer.from(text.slice(start), "utf8"));
  return Buffer.concat(chunks);
}

if (import.meta.main) {
  const path = process.argv[2];
  let text: string;
  if (path === undefined) {
    // Python reads stdin with surrogateescape under the C/C.UTF-8 locale cron uses.
    text = decodeSurrogateEscape(readFileSync(0));
  } else {
    try {
      // Strict like Python's open(encoding="utf-8"), and keep a BOM as Python does.
      text = UTF8.decode(readFileSync(path));
    } catch (error) {
      process.stderr.write(`timesheet: ${error instanceof TypeError ? "input is not valid UTF-8" : error}\n`);
      process.exit(1);
    }
  }
  const { entries, skipped } = parse(text);
  process.stdout.write(encodeSurrogateEscape(render(summarize(entries), skipped)));
}
