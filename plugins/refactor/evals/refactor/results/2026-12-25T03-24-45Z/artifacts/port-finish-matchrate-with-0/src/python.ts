// The Python built-in behaviors the timesheet summary depends on, matching CPython 3.11+.

// str.isspace() characters. Unlike String#trim, this includes \x1c-\x1f and \x85 but not the BOM.
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const LEADING = new RegExp(`^${SPACE}+`);
const TRAILING = new RegExp(`(?<!${SPACE})${SPACE}+$`);
// str.splitlines() boundaries.
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c-\\x1e\\x85\\u2028\\u2029]");

export const lstrip = (text: string): string => text.replace(LEADING, "");
export const strip = (text: string): string => lstrip(text).replace(TRAILING, "");
export const splitLines = (text: string): string[] => text.split(LINE_BREAK);

const DIGITS = "\\p{Nd}(?:_?\\p{Nd})*";
const FLOAT = new RegExp(`^[+-]?(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:[eE][+-]?${DIGITS})?$`, "u");

// Nd characters come in contiguous runs of ten, starting at zero.
function asciiDigit(char: string): string {
  const code = char.codePointAt(0)!;
  let zero = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
  return String((code - zero) % 10);
}

/** float(text), or undefined where Python raises ValueError. */
export function float(text: string): number | undefined {
  const special = /^([+-]?)(inf|infinity|nan)$/i.exec(text);
  if (special) {
    if (special[2].toLowerCase() === "nan") return NaN;
    return special[1] === "-" ? -Infinity : Infinity;
  }
  if (!FLOAT.test(text)) return undefined;
  return Number(text.replaceAll("_", "").replace(/\p{Nd}/gu, asciiDigit));
}

const DAY_MS = 86_400_000;

function utc(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

/** Monday is 0. */
const weekday = (date: Date): number => (date.getUTCDay() + 6) % 7;

export function isoWeek(date: Date): number {
  const thursday = new Date(date.getTime() + (3 - weekday(date)) * DAY_MS);
  const start = utc(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / (7 * DAY_MS)) + 1;
}

/** date.fromisoformat(text), or undefined where Python raises ValueError. */
export function fromIsoFormat(text: string): Date | undefined {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const [year, month, day] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const date = utc(year, month, day);
    return year >= 1 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : undefined;
  }
  const weekDate = /^(\d{4})(-?)W(\d\d)(?:\2(\d))?$/.exec(text);
  if (!weekDate) return undefined;
  const [year, week, day] = [weekDate[1], weekDate[3], weekDate[4] ?? "1"].map(Number);
  // January 4 is always in week 1. December 28 is always in the last week.
  const fourth = utc(year, 1, 4);
  if (year < 1 || week < 1 || week > isoWeek(utc(year, 12, 28)) || day < 1 || day > 7) return undefined;
  const date = new Date(fourth.getTime() + ((week - 1) * 7 + day - 1 - weekday(fourth)) * DAY_MS);
  return date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999 ? date : undefined;
}

const YPOGEGRAMMI = String.fromCharCode(0x345);
const CAPITAL_IOTA = String.fromCharCode(0x399);

function titleChar(char: string): string {
  if (/\p{Lt}/u.test(char)) return char;
  const code = char.codePointAt(0)!;
  // Georgian Mkhedruli has an uppercase form but is its own titlecase.
  if ((code >= 0x10d0 && code <= 0x10fa) || (code >= 0x10fd && code <= 0x10ff)) return char;
  // The digraphs at U+01C4-01CC (in threes) and U+01F1-01F3 titlecase to the middle form.
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(0x1c5 + Math.floor((code - 0x1c4) / 3) * 3);
  if (code >= 0x1f1 && code <= 0x1f3) return String.fromCodePoint(0x1f2);
  // Greek with iota subscript titlecases to the precomposed "prosgegrammi" letter.
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCodePoint(code | 8);
  if (code === 0x1fb3 || code === 0x1fc3 || code === 0x1ff3) return String.fromCodePoint(code + 9);
  // U+0149 expands to an apostrophe and N, and the N stays capital.
  if (code === 0x149) return char.toUpperCase();
  const [first, ...rest] = char.toUpperCase();
  // Multi-character expansions such as sharp s -> Ss capitalize only the first letter.
  return first + rest.join("").replaceAll(CAPITAL_IOTA, YPOGEGRAMMI).toLowerCase();
}

/** str.title(): a letter is capitalized when the character before it has no case. */
export function title(text: string): string {
  let out = "";
  let afterCased = false;
  let index = 0;
  for (const char of text) {
    if (!afterCased) out += titleChar(char);
    // Capital sigma lowercases differently at the end of a word.
    else if (char.codePointAt(0) === 0x3a3) {
      const final = !/^\p{Case_Ignorable}*\p{Cased}/u.test(text.slice(index + 1));
      out += String.fromCharCode(final ? 0x3c2 : 0x3c3);
    } else out += char.toLowerCase();
    afterCased = /\p{Cased}/u.test(char);
    index += char.length;
  }
  return out;
}

/** Orders strings by code point, as Python does. */
export function compare(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < left.length && i < right.length; i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

export const ljust = (text: string, width: number): string => text + " ".repeat(Math.max(0, width - [...text].length));

/** format(value, ".1f"): exact ties round to even, where toFixed rounds them away from zero. */
export function fixed1(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.0`;
  if (Object.is(value, -0)) return "-0.0";
  // The only doubles exactly halfway between two tenths end in .25 or .75.
  if (Number.isInteger(value * 4) && !Number.isInteger(value * 2)) {
    const hundredths = value.toFixed(2);
    // An even tenth is kept by dropping the 5. An odd one rounds away from zero, which toFixed does.
    if (/[02468]5$/.test(hundredths)) return hundredths.slice(0, -1);
  }
  return value.toFixed(1);
}
