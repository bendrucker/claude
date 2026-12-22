// Python text, number, and date rules that JavaScript's closest built-ins do not
// follow. The timesheet report was first written in Python, and its output for
// existing exports depends on them.

const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/;
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const OUTER_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");

/** `str.splitlines()`, except that a final line break yields a trailing empty line. */
export function splitLines(text: string): string[] {
  return text.split(LINE_BREAK);
}

/** `str.strip()`. Unlike `trim()`, it keeps a byte order mark. */
export function strip(text: string): string {
  return text.replace(OUTER_SPACE, "");
}

/** Orders strings by code point. `<` orders by UTF-16 unit, which misplaces emoji. */
export function compareCodePoints(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

/** `str.ljust()`, which counts code points. */
export function padEnd(text: string, width: number): string {
  return text + " ".repeat(Math.max(0, width - [...text].length));
}

const DIGRAPHS = [["Ǆ", "ǅ", "ǆ"], ["Ǉ", "ǈ", "ǉ"], ["Ǌ", "ǋ", "ǌ"], ["Ǳ", "ǲ", "ǳ"]];

function titleCaseLetter(letter: string): string {
  const digraph = DIGRAPHS.find((forms) => forms.includes(letter));
  if (digraph) return digraph[1];
  // Georgian has capitals but does not use them for title case.
  if (/[\u10d0-\u10ff]/.test(letter)) return letter;
  if (letter === "ŉ") return "ʼN";
  // A Greek iota subscript stays a subscript instead of becoming a capital iota.
  const decomposed = letter.normalize("NFD");
  if (decomposed.length > 1 && decomposed.endsWith("\u0345")) {
    const capital = decomposed.slice(0, -1).toUpperCase().normalize("NFC");
    const titled = capital + "\u0345";
    return capital.length === 1 ? titled.normalize("NFC") : titled;
  }
  const [first, ...rest] = letter.toUpperCase();
  return first + rest.join("").toLowerCase();
}

/** `str.title()`: a word starts at every letter that does not follow a letter. */
export function titleCase(text: string): string {
  // Lowercase the whole text once, because the form of a Greek sigma depends on
  // its neighbors. Lowercasing can lengthen text, so map each offset.
  const lower = text.toLowerCase();
  const lowerOffset = (offset: number) => text.slice(0, offset).toLowerCase().length;
  return text.replace(/\p{Cased}+/gu, (word, offset: number) => {
    const [first] = word;
    const rest = lower.slice(lowerOffset(offset + first.length), lowerOffset(offset + word.length));
    return titleCaseLetter(first) + rest;
  });
}

function asciiDigit(digit: string): string {
  // Decimal digits are assigned in runs of ten, starting at zero.
  const codePoint = digit.codePointAt(0)!;
  let zero = codePoint;
  while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
  return String((codePoint - zero) % 10);
}

const DIGITS = "\\d+(?:_\\d+)*";
const FLOAT = new RegExp(`^[+-]?(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?$`, "i");

/** `float()` on stripped text, or undefined where Python raises ValueError. */
export function parseFloatStrict(text: string): number | undefined {
  const ascii = text.replace(/\p{Nd}/gu, asciiDigit);
  if (FLOAT.test(ascii)) return Number(ascii.replaceAll("_", ""));
  if (/^[+-]?nan$/i.test(ascii)) return NaN;
  if (/^[+-]?inf(?:inity)?$/i.test(ascii)) return ascii.startsWith("-") ? -Infinity : Infinity;
  return undefined;
}

/** `f"{value:.1f}"`: exact ties round to even, where `toFixed` rounds them up. */
export function formatTenths(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value < 0 ? "-inf" : "inf";
  const magnitude = Math.abs(value);
  // Only .25 and .75 are exact ties, and .75 rounds up to an even digit anyway.
  if (magnitude % 1 === 0.25) return `${value < 0 ? "-" : ""}${Math.trunc(magnitude)}.2`;
  if (magnitude >= 1e21) return `${BigInt(value)}.0`;
  return value.toFixed(1);
}

const DAY_MS = 86_400_000;

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  // Date.UTC would read years 0 to 99 as 1900 to 1999.
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

/** `date.isocalendar()[1]`: weeks start on Monday, and week 1 holds the first Thursday. */
export function isoWeek(day: Date): number {
  const thursday = new Date(day.getTime() + (3 - ((day.getUTCDay() + 6) % 7)) * DAY_MS);
  const yearStart = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - yearStart.getTime()) / (7 * DAY_MS)) + 1;
}

/**
 * `date.fromisoformat()`, or undefined where Python raises ValueError. Accepts
 * 2026-01-05, 20260105, and the week forms 2026-W02, 2026-W02-1, and 2026W021.
 */
export function parseIsoDate(text: string): Date | undefined {
  // Python checks for a total of 10 bytes, then ignores the two after a compact
  // date, so 2026010512 is January 5.
  const padded = /^(\d{8}|\d{4}W\d{3})[^]{1,2}$/.exec(text);
  if (padded && Buffer.byteLength(text) === 10) return parseIsoDate(padded[1]);
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const [year, month, day] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const date = utcDate(year, month, day);
    // An impossible day such as February 30 rolls over into another month.
    return year > 0 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : undefined;
  }
  const weekly = /^(\d{4})(-?)W(\d\d)(?:\2(\d))?$/.exec(text);
  if (!weekly) return undefined;
  const [year, week, weekday] = [weekly[1], weekly[3], weekly[4] ?? "1"].map(Number);
  if (year === 0 || weekday < 1 || weekday > 7) return undefined;
  // January 4 is always in week 1.
  const january4 = utcDate(year, 1, 4);
  const monday = january4.getTime() - ((january4.getUTCDay() + 6) % 7) * DAY_MS;
  const date = new Date(monday + ((week - 1) * 7 + weekday - 1) * DAY_MS);
  return isoWeek(date) === week && date.getUTCFullYear() <= 9999 ? date : undefined;
}
