import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// The parsing, casing, sorting and number formatting below follow Python's rules,
// which the summary has always used and JavaScript's built-ins do not match.

/** The line endings of `str.splitlines`. */
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\p{Zl}\p{Zp}]/u;

/** Unlike `trim`, keeps a byte order mark, so a line starting with one is handled as before. */
const OUTER_SPACE = /^[\p{White_Space}\x1c-\x1f]+|[\p{White_Space}\x1c-\x1f]+$/gu;
const strip = (text: string): string => text.replace(OUTER_SPACE, "");

/** YYYY-MM-DD, YYYYMMDD, YYYY-Www[-D] or YYYYWww[D]. */
const ISO_DATE = /^(\d{4})(?:(-?)(\d\d)\2(\d\d)|-W(\d\d)(?:-(\d))?|W(\d\d)(\d)?)$/;

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

const weekday = (day: Date): number => (day.getUTCDay() + 6) % 7; // Monday is 0

/** ISO 8601 week number: the week belongs to the year that holds its Thursday. */
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (3 - weekday(day)) * DAY_MS);
  const yearStart = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - yearStart.getTime()) / (7 * DAY_MS)) + 1;
}

function parseDate(text: string): Date | null {
  const match = ISO_DATE.exec(text);
  if (!match) return null;
  const [, yearText, , month, dayOfMonth, dashWeek, dashDay, bareWeek, bareDay] = match;
  const year = Number(yearText);
  if (year < 1) return null;

  if (month !== undefined) {
    const date = utcDate(year, Number(month), Number(dayOfMonth));
    const rolledOver = date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(dayOfMonth);
    return rolledOver ? null : date;
  }

  const week = Number(dashWeek ?? bareWeek);
  const day = Number(dashDay ?? bareDay ?? 1);
  if (week < 1 || day < 1 || day > 7) return null;
  const january4 = utcDate(year, 1, 4); // always in week 1
  const date = new Date(january4.getTime() + ((week - 1) * 7 + day - 1 - weekday(january4)) * DAY_MS);
  return weekOf(date) === week && date.getUTCFullYear() <= 9999 ? date : null;
}

const DIGITS = String.raw`\d(?:_?\d)*`;
const FLOAT = new RegExp(
  String.raw`^[+-]?(?:(?:${DIGITS}(?:\.(?:${DIGITS})?)?|\.${DIGITS})(?:e[+-]?${DIGITS})?|inf(?:inity)?|nan)$`,
  "i",
);

/** Value of a decimal digit in any script. Each script's digits are a run of ten from zero. */
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

/** Python's `float`. `Number` would read "" as 0 and accept "0x10". */
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  if (!FLOAT.test(ascii)) return null;
  if (/nan/i.test(ascii)) return NaN;
  if (/inf/i.test(ascii)) return ascii.startsWith("-") ? -Infinity : Infinity;
  return Number(ascii.replaceAll("_", ""));
}

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of text.split(LINE_BREAK)) {
    const content = strip(line);
    if (content === "" || content.startsWith("#")) continue;
    const fields = line.split(",").map(strip);
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    const day = parseDate(dayText);
    const hours = parseHours(hoursText);
    if (day === null || hours === null) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

const IOTA_SUBSCRIPT = String.fromCodePoint(0x345);

/** Titlecase form of one character, which for a few differs from its uppercase form. */
function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  // The digraphs at U+01C4-01CC and U+01F1-01F3 have a titlecase form of their own.
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(0x1c5 + 3 * Math.floor((code - 0x1c4) / 3));
  if (code >= 0x1f1 && code <= 0x1f3) return String.fromCodePoint(0x1f2);
  // Georgian letters have uppercase forms but are unchanged by titlecasing.
  if (code >= 0x10d0 && code <= 0x10ff) return char;
  // Greek letters with an iota subscript keep it as a subscript.
  const parts = char.normalize("NFD");
  if (code >= 0x1f80 && code <= 0x1fff && parts.includes(IOTA_SUBSCRIPT)) {
    const base = parts.replace(IOTA_SUBSCRIPT, "").normalize("NFC");
    const titled = titleChar(base);
    // Compose only onto a single letter: composing "Α" plus an accent would reorder the two marks.
    return titled.length === 1 ? (titled + IOTA_SUBSCRIPT).normalize("NFC") : titled + IOTA_SUBSCRIPT;
  }
  // Where uppercasing gives several characters ("ß" to "SS"), only the first letter stays uppercase.
  const upper = char.toUpperCase();
  const [head] = /^\P{Cased}*\p{Cased}?/u.exec(upper)!;
  return head + upper.slice(head.length).toLowerCase();
}

// The neighbors that make a capital sigma the last letter of a word, looking past case-ignorable marks.
const CASED_BEFORE = /(?!\p{Case_Ignorable})\p{Cased}\p{Case_Ignorable}*$/u;
const CASED_AFTER = /^\p{Case_Ignorable}*(?!\p{Case_Ignorable})\p{Cased}/u;

/** Python's `str.title`: a new word starts after any uncased character, not only after a space. */
function titleCase(text: string): string {
  let out = "";
  let afterCased = false;
  let end = 0;
  for (const char of text) {
    end += char.length;
    if (!afterCased) out += titleChar(char);
    // A capital sigma that ends a word has its own lowercase form.
    else if (char === "Σ" && CASED_BEFORE.test(text.slice(0, end - 1)) && !CASED_AFTER.test(text.slice(end))) out += "ς";
    else out += char.toLowerCase();
    afterCased = /\p{Cased}/u.test(char);
  }
  return out;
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
    slot.projects.add(titleCase(project));
  }
  return weeks;
}

/** Orders by code point. `localeCompare` and the default sort order differently. */
function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const difference = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}

/** Python's `.1f`: an exact tie rounds to even (2.25 is "2.2"), where `toFixed` rounds up. */
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (!Number.isFinite(value)) return value > 0 ? "inf" : "-inf";
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.0`; // `toFixed` switches to exponents
  // Only odd multiples of 0.25 are exactly halfway between two tenths.
  if (Math.abs((value * 4) % 2) !== 1) return value.toFixed(1);
  const below = Math.floor(value * 10);
  return ((below % 2 === 0 ? below : below + 1) / 10).toFixed(1);
}

/** Pads to a width counted in code points, so an emoji counts once. */
const padName = (name: string): string => name + " ".repeat(Math.max(0, 12 - [...name].length));

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort((a, b) => {
      const left = people.get(a)!.hours;
      const right = people.get(b)!.hours;
      if (left > right) return -1;
      if (left < right) return 1;
      return compareText(a.toLowerCase(), b.toLowerCase());
    });
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // in printed order: float addition order can change the last digit
      out.push(`  ${padName(name)} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8, as before, rather than mail a report with replacement characters.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
