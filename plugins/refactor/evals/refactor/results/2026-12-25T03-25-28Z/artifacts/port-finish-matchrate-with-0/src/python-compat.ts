/**
 * Python built-ins that the timesheet report depends on and whose JavaScript
 * counterparts behave differently.
 */

const DAY_MS = 86_400_000;

// str.isspace(): unlike \s, includes U+001C-U+001F and U+0085 and excludes U+FEFF.
const LEADING_SPACE =
  /^[\t-\r\x1c-\x20\x85\xa0\u{1680}\u{2000}-\u{200a}\u{2028}\u{2029}\u{202f}\u{205f}\u{3000}]+/u;

/** str.strip() */
export function strip(text: string): string {
  const start = text.replace(LEADING_SPACE, "");
  let end = start.length;
  while (end > 0 && LEADING_SPACE.test(start.charAt(end - 1))) end--;
  return start.slice(0, end);
}

/** str.splitlines(), except that a trailing line break yields a final empty line. */
export function splitLines(text: string): string[] {
  return text.split(/\r\n|[\n-\r\x1c-\x1e\x85\u{2028}\u{2029}]/u);
}

/** Any Unicode decimal digit to ASCII. Every such digit sits in a run of whole 0-9 blocks. */
function asciiDigit(digit: string): string {
  const code = digit.codePointAt(0)!;
  let below = 0;
  while (/\p{Nd}/u.test(String.fromCodePoint(code - below - 1))) below++;
  return String(below % 10);
}

const FLOAT = /^[+-]?(?:\d+(?:_\d+)*\.?(?:\d+(?:_\d+)*)?|\.\d+(?:_\d+)*)(?:e[+-]?\d+(?:_\d+)*)?$/i;

/** float(text) for already stripped text; undefined where Python raises ValueError. */
export function parseFloatStrict(text: string): number | undefined {
  const ascii = text.replace(/(?![0-9])\p{Nd}/gu, asciiDigit);
  if (/^[+-]?nan$/i.test(ascii)) return Number.NaN;
  if (/^[+-]?inf(?:inity)?$/i.test(ascii)) return ascii.startsWith("-") ? -Infinity : Infinity;
  return FLOAT.test(ascii) ? Number(ascii.replaceAll("_", "")) : undefined;
}

/** Date.UTC() without its remapping of years 0-99 to 1900-1999. */
function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

/** date.isocalendar().week */
export function isoWeek(day: Date): number {
  // A week belongs to the year that contains its Thursday.
  const thursday = new Date(day.getTime() + (3 - ((day.getUTCDay() + 6) % 7)) * DAY_MS);
  const start = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / DAY_MS / 7) + 1;
}

/** date.fromisoformat(text); undefined where Python raises ValueError. */
export function parseIsoDate(text: string): Date | undefined {
  const calendar = /^(\d{4})(-?)(\d{2})\2(\d{2})$/.exec(text);
  if (calendar) {
    const [year, month, day] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const date = utcDate(year, month, day);
    const exists = date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
    return year >= 1 && exists ? date : undefined;
  }
  const weekly = /^(\d{4})(-?)W(\d{2})(?:\2([1-7]))?$/.exec(text);
  if (weekly) {
    const [year, week, weekday] = [weekly[1], weekly[3], weekly[4] ?? 1].map(Number);
    // January 4th is always in week 1.
    const fourth = utcDate(year, 1, 4);
    const offset = (week - 1) * 7 + (weekday - 1) - ((fourth.getUTCDay() + 6) % 7);
    const date = new Date(fourth.getTime() + offset * DAY_MS);
    const exists = isoWeek(date) === week && date.getUTCFullYear() <= 9999;
    return year >= 1 && exists ? date : undefined;
  }
  return undefined;
}

// Uppercase digraph letters (DZ, LJ, NJ) to their titlecase forms (Dz, Lj, Nj).
const DIGRAPHS: Record<string, string> = {
  "\u{1c4}": "\u{1c5}",
  "\u{1c7}": "\u{1c8}",
  "\u{1ca}": "\u{1cb}",
  "\u{1f1}": "\u{1f2}",
};

/** Unicode titlecase of one character; JavaScript only exposes uppercase. */
function titleChar(char: string): string {
  // Already titlecase, or Georgian, which has uppercase but no titlecase.
  if (/[\p{Lt}\u{10d0}-\u{10ff}]/u.test(char)) return char;
  const upper = char.toUpperCase();
  // Sharp s and the ligatures: only the first letter is capitalized.
  if (/[\u{df}\u{587}\u{fb00}-\u{fb17}]/u.test(char)) {
    return upper.charAt(0) + upper.slice(1).toLowerCase();
  }
  // Greek iota subscript stays a subscript instead of becoming a capital iota.
  if (/[\u{1f80}-\u{1fff}]/u.test(char) && /.\u{399}$/u.test(upper)) {
    const title = `${upper.slice(0, -1)}\u{345}`;
    return title.length === 2 ? title.normalize("NFC") : title;
  }
  return DIGRAPHS[upper] ?? upper;
}

/** str.title(): capitalizes after every uncased character, so "o'brien" becomes "O'Brien". */
export function titleCase(text: string): string {
  return text.replace(/\p{Cased}+/gu, (run: string, offset: number) => {
    const first = String.fromCodePoint(run.codePointAt(0)!);
    // Lowercase with the whole text in view: a final sigma depends on its surroundings.
    const lower = text.toLowerCase().slice(text.slice(0, offset).toLowerCase().length);
    return titleChar(first) + lower.slice(first.toLowerCase().length, run.toLowerCase().length);
  });
}

/** Python string ordering: by code point, not by UTF-16 unit or locale. */
export function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < left.length && i < right.length; i++) {
    const diff = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (diff !== 0) return diff;
  }
  return left.length - right.length;
}

/** str.ljust(width), counting code points. */
export function padRight(text: string, width: number): string {
  return text + " ".repeat(Math.max(0, width - [...text].length));
}

/** f"{value:.1f}" */
export function formatTenths(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value < 0 ? "-inf" : "inf";
  const size = Math.abs(value);
  // toFixed() switches to exponents here, where every double is an integer.
  if (size >= 1e21) return `${BigInt(value)}.0`;
  // Exact ties round to even: 8.25 is "8.2", while toFixed() gives "8.3".
  if (size % 1 === 0.25) return `${value < 0 ? "-" : ""}${Math.trunc(size)}.2`;
  return value.toFixed(1);
}
