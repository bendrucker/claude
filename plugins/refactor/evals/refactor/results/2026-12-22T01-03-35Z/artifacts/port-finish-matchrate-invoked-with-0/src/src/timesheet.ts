import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// The line boundaries of Python's str.splitlines().
const LINE_BREAK = new RegExp("\\r\\n|[\\n-\\r\\x1c-\\x1e\\x85\\u2028\\u2029]");

// Whitespace as Python's str.strip() sees it. Unlike trim(), it includes
// U+001C-U+001F and U+0085, and leaves a byte order mark (U+FEFF) in place.
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const OUTER_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");
const strip = (text: string): string => text.replace(OUTER_SPACE, "");

const DAY_MS = 86_400_000;

// The forms date.fromisoformat() accepts: calendar or ISO week date, with or without dashes.
const ISO_DATE = /^(\d{4})(?:-(\d\d)-(\d\d)|(\d\d)(\d\d)|-W(\d\d)(?:-(\d))?|W(\d\d)(\d)?)$/;

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC() would read years 0-99 as 1900-1999
  return date;
}

/** ISO 8601 week number. */
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (3 - ((day.getUTCDay() + 6) % 7)) * DAY_MS);
  const newYear = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - newYear.getTime()) / (7 * DAY_MS)) + 1;
}

function parseDay(text: string): Date | null {
  const match = ISO_DATE.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  if (year === 0) return null;

  const month = match[2] ?? match[4];
  if (month !== undefined) {
    const dayOfMonth = Number(match[3] ?? match[5]);
    const date = utcDate(year, Number(month), dayOfMonth);
    // An out-of-range month or day rolls over into another month.
    return date.getUTCMonth() === Number(month) - 1 && date.getUTCDate() === dayOfMonth ? date : null;
  }

  const week = Number(match[6] ?? match[8]);
  const weekday = Number(match[7] ?? match[9] ?? 1);
  if (week < 1 || weekday < 1 || weekday > 7) return null;
  const jan4 = utcDate(year, 1, 4); // always in week 1
  const offset = (week - 1) * 7 + weekday - 1 - ((jan4.getUTCDay() + 6) % 7);
  const date = new Date(jan4.getTime() + offset * DAY_MS);
  // weekOf() rejects week 53 of a 52-week year.
  return weekOf(date) === week && date.getUTCFullYear() <= 9999 ? date : null;
}

const DIGITS = "\\d(?:_?\\d)*";
const PY_FLOAT = new RegExp(
  `^[+-]?(?:(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?|inf(?:inity)?|nan)$`,
  "i",
);

/** Value of any Unicode decimal digit. Each script's digits are a contiguous run starting at zero. */
function digitValue(char: string): string {
  const code = char.codePointAt(0)!;
  let before = 0;
  while (/\p{Nd}/u.test(String.fromCodePoint(code - before - 1))) before++;
  return String(before % 10);
}

/** Python's float(). Returns null where it would raise; NaN is a valid result. */
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  if (!PY_FLOAT.test(ascii)) return null;
  if (/inf/i.test(ascii)) return ascii.startsWith("-") ? -Infinity : Infinity;
  return Number(ascii.replaceAll("_", "")); // "nan" becomes NaN here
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
    const day = parseDay(dayText);
    const hours = parseHours(hoursText);
    if (day === null || hours === null) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

/** Titlecase of one character, which differs from uppercase for a few (ß becomes Ss, not SS). */
function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(code - ((code - 0x1c4) % 3) + 1);
  if (code >= 0x1f1 && code <= 0x1f3) return String.fromCodePoint(0x1f2);
  if (code >= 0x10d0 && code <= 0x10ff) return char; // Georgian
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCodePoint(code | 8);
  if (code === 0x1fb3 || code === 0x1fc3 || code === 0x1ff3) return String.fromCodePoint(code + 9);
  if (code === 0x1fbc || code === 0x1fcc || code === 0x1ffc) return char;
  let upper = char.toUpperCase();
  // In polytonic Greek the iota stays a subscript (U+0345) instead of becoming a capital (U+0399).
  if (code >= 0x1f00 && code <= 0x1fff) upper = upper.replace(/(?<=.)Ι/, String.fromCodePoint(0x345));
  return upper.replace(/(?<=\p{Cased}.*)./gu, (rest) => rest.toLowerCase());
}

// A sigma that ends a word. Case-ignorable characters are looked past, even ones that are also cased.
const FINAL_SIGMA =
  /(?<=(?!\p{Case_Ignorable})\p{Cased}\p{Case_Ignorable}*)Σ(?!\p{Case_Ignorable}*(?!\p{Case_Ignorable})\p{Cased})/gu;

/** Python's str.title(): a new word starts after any uncased character, so "o'neil" becomes "O'Neil". */
function titleCase(text: string): string {
  let out = "";
  let afterCased = false;
  for (const char of text.replace(FINAL_SIGMA, "ς")) {
    out += afterCased ? char.toLowerCase() : titleChar(char);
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

// Python orders strings by code point; UTF-8 bytes sort the same way.
const byCodePoint = (a: string, b: string): number => Buffer.compare(Buffer.from(a), Buffer.from(b));

/** Python's format(x, ".1f"). */
function oneDecimal(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  if (Math.abs(x) >= 1e21) return `${BigInt(x)}.0`; // toFixed() switches to exponent notation
  // Python rounds an exact tie to even, toFixed() away from zero. They disagree on x.25.
  if (Math.abs(x % 1) === 0.25) return (x - Math.sign(x) * 0.05).toFixed(1);
  return x.toFixed(1);
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort(
      (a, b) => people.get(b)!.hours - people.get(a)!.hours || byCodePoint(a.toLowerCase(), b.toLowerCase()),
    );
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // in print order: float addition order can change the rounded total
      const padding = " ".repeat(Math.max(0, 12 - [...name].length)); // padEnd() counts UTF-16 units
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(byCodePoint).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8, and keep a byte order mark, as the Python reader does.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
