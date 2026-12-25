// The Python built-ins that legacy/timesheet.py relied on, where the JavaScript
// near-equivalents behave differently.

// str.isspace(). Unlike String.prototype.trim, it includes U+001C-001F and
// U+0085 and excludes U+FEFF (the byte order mark).
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const LEADING_SPACE = new RegExp(`^${SPACE}+`);
const TRAILING_SPACE = new RegExp(`(?<!${SPACE})${SPACE}+$`);
// str.splitlines() breaks on more than \n and \r\n.
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\v\\f\\r\\x1c-\\x1e\\x85\\u2028\\u2029]");

export const lstrip = (text: string): string => text.replace(LEADING_SPACE, "");
export const strip = (text: string): string => lstrip(text).replace(TRAILING_SPACE, "");
export const splitLines = (text: string): string[] => text.split(LINE_BREAK);

// date.fromisoformat(): calendar or ISO week dates, with or without dashes.
const CALENDAR_DATE = /^(\d{4})(-?)(\d\d)\2(\d\d)$/;
const WEEK_DATE = /^(\d{4})(-?)W(\d\d)(?:\2(\d))?$/;
const DAY_MS = 86_400_000;

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC would read year 26 as 1926
  return date;
}

export function isoWeek(day: Date): number {
  // A week belongs to the year that contains its Thursday.
  const thursday = new Date(day.getTime() + (3 - ((day.getUTCDay() + 6) % 7)) * DAY_MS);
  const start = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / (7 * DAY_MS)) + 1;
}

export function parseDate(text: string): Date | null {
  const calendar = CALENDAR_DATE.exec(text);
  if (calendar) {
    const [year, month, day] = [Number(calendar[1]), Number(calendar[3]), Number(calendar[4])];
    const date = utcDate(year, month, day);
    // Out-of-range parts roll over, so 02-30 comes back as a date in March.
    return year >= 1 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
  }
  const weekly = WEEK_DATE.exec(text);
  if (!weekly) return null;
  const [year, week, weekday] = [Number(weekly[1]), Number(weekly[3]), Number(weekly[4] ?? 1)];
  if (year < 1 || week < 1 || weekday < 1 || weekday > 7) return null;
  const jan4 = utcDate(year, 1, 4);
  const firstMonday = jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * DAY_MS;
  const date = new Date(firstMonday + ((week - 1) * 7 + weekday - 1) * DAY_MS);
  // Rejects week 53 of a 52-week year, and dates past year 9999.
  return isoWeek(date) === week && date.getUTCFullYear() <= 9999 ? date : null;
}

// float(). Returns null where Python raises ValueError; "nan" is a valid float.
const DIGITS = "\\d(?:_?\\d)*";
const FLOAT = new RegExp(
  `^[+-]?(?:inf(?:inity)?|nan|(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?)$`,
  "i", // without the u flag, this matches ASCII letters only
);

function digitValue(char: string): string {
  // Unicode decimal digits come in contiguous runs of ten, starting at zero.
  const code = char.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

export function parseFloatStrict(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  if (!FLOAT.test(ascii)) return null;
  const sign = ascii.startsWith("-") ? -1 : 1;
  const body = ascii.replace(/^[+-]/, "").toLowerCase();
  if (body === "nan") return NaN;
  if (body.startsWith("inf")) return sign * Infinity;
  return sign * Number(body.replaceAll("_", ""));
}

// str.title(): a letter is capitalized when the character before it is uncased,
// so "o'brien data-eng" becomes "O'Brien Data-Eng".
function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  // DŽ, LJ, NJ and DZ have a title case form between their upper and lower forms.
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(0x1c5 + Math.floor((code - 0x1c4) / 3) * 3);
  if (code >= 0x1f1 && code <= 0x1f3) return "ǲ";
  // Georgian has upper case letters but does not use them for title case.
  if (code >= 0x10d0 && code <= 0x10ff) return char;
  // Greek with iota subscript: title case keeps the subscript.
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCodePoint(code | 8);
  if (code === 0x1fb3 || code === 0x1fc3 || code === 0x1ff3) return String.fromCodePoint(code + 9);
  if (code === 0x1fbc || code === 0x1fcc || code === 0x1ffc) return char;
  const upper = char.toUpperCase();
  const [first, ...rest] = upper;
  // Multi-letter expansions such as ß -> Ss and ﬁ -> Fi.
  if (rest.length > 0 && /\p{Cased}/u.test(first)) {
    return first + rest.join("").toLowerCase().replace("ι", "ͅ");
  }
  return upper;
}

// A sigma is final when it follows a cased letter and none follows it, looking
// past case-ignorable characters. U+0345 is both, and counts only as ignorable.
const LETTER = "(?!\\p{Case_Ignorable})\\p{Cased}";
const FINAL = `(?<=${LETTER}\\p{Case_Ignorable}*)Σ(?!\\p{Case_Ignorable}*${LETTER})`;
const FINAL_SIGMA = new RegExp(FINAL, "uy");
const FINAL_SIGMAS = new RegExp(FINAL, "gu");

export const lower = (text: string): string => text.replace(FINAL_SIGMAS, "ς").replaceAll("Σ", "σ").toLowerCase();

export function title(text: string): string {
  let out = "";
  let afterCased = false;
  let index = 0;
  for (const char of text) {
    if (!afterCased) out += titleChar(char);
    else if (char === "Σ") {
      FINAL_SIGMA.lastIndex = index;
      out += FINAL_SIGMA.test(text) ? "ς" : "σ";
    } else out += char.toLowerCase();
    afterCased = /\p{Cased}/u.test(char);
    index += char.length;
  }
  return out;
}

// Python orders strings by code point; JavaScript orders by UTF-16 code unit.
export function compareStrings(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (i === a.length || i === b.length) return a.length - b.length;
  return a.codePointAt(i)! - b.codePointAt(i)!;
}

// str.ljust() counts code points; padEnd counts UTF-16 code units.
export const ljust = (text: string, width: number): string => text + " ".repeat(Math.max(0, width - [...text].length));

// format(value, ".1f"): exact ties go to the even digit, where toFixed goes up.
export function fixed1(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.0`; // toFixed switches to exponents
  if (Object.is(value, -0)) return "-0.0";
  // The only doubles exactly halfway between two tenths are odd quarters.
  if (Number.isInteger(value * 4) && !Number.isInteger(value * 2)) {
    const exact = value.toFixed(2); // ends in 25 or 75
    return exact.slice(0, -2) + (exact.endsWith("25") ? "2" : "8");
  }
  return value.toFixed(1);
}
