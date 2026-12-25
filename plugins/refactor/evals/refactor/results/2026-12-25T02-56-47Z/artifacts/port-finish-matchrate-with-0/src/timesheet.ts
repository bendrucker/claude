import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// Line and whitespace rules of the original Python. They differ from JavaScript's `trim`, which
// strips a byte order mark and keeps the control-character separators.
const LINE_BREAK = new RegExp("\\r\\n|[\\n-\\r\\x1c-\\x1e\\x85\\u2028\\u2029]");
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const OUTER_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");

function strip(text: string): string {
  return text.replace(OUTER_SPACE, "");
}

// ISO 8601 dates as Python's `date.fromisoformat` accepts them. The compact forms tolerate two
// trailing bytes, because Python checks the total length and not where the date ends.
const TWO_BYTES = "(?:[\\0-\\x7f]{2}|[\\x80-\\u07ff])";
const CALENDAR_DATE = new RegExp(`^(\\d{4})(?:-(\\d\\d)-(\\d\\d)|(\\d\\d)(\\d\\d)${TWO_BYTES}?)$`);
const WEEK_DATE = new RegExp(`^(\\d{4})(?:-W(\\d\\d)(?:-(\\d))?|W(\\d\\d)(?:(\\d)${TWO_BYTES}?)?)$`);

function parseDay(text: string): Date | null {
  const calendar = CALENDAR_DATE.exec(text);
  if (calendar) {
    const iso = `${calendar[1]}-${calendar[2] ?? calendar[4]}-${calendar[3] ?? calendar[5]}`;
    const day = new Date(`${iso}T00:00:00Z`);
    // The round trip rejects days such as February 30 that `Date` rolls into the next month.
    const valid = !Number.isNaN(day.getTime()) && day.toISOString().startsWith(iso);
    return valid && day.getUTCFullYear() >= 1 ? day : null;
  }
  const weekDate = WEEK_DATE.exec(text);
  if (weekDate) {
    const week = Number(weekDate[2] ?? weekDate[4]);
    const weekday = Number(weekDate[3] ?? weekDate[5] ?? 1);
    if (weekDate[1] === "0000" || weekday < 1 || weekday > 7) return null;
    const jan4 = new Date(`${weekDate[1]}-01-04T00:00:00Z`); // always in week 1
    const offset = (week - 1) * 7 + (weekday - 1) - daysSinceMonday(jan4);
    const day = new Date(jan4.getTime() + offset * DAY_MS);
    return weekOf(day) === week && day.getUTCFullYear() <= 9999 ? day : null;
  }
  return null;
}

// Python's `float` grammar: any Unicode decimal digits, underscores between digits, inf and nan.
const DIGITS = "\\d(?:_?\\d)*";
const FLOAT = new RegExp(`^[+-]?(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?$`, "i");

function toAsciiDigit(digit: string): string {
  // Decimal digits are encoded in consecutive runs of ten that start at zero.
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, toAsciiDigit);
  if (FLOAT.test(ascii)) return Number(ascii.replaceAll("_", ""));
  if (/^[+-]?nan$/i.test(ascii)) return NaN;
  if (/^[+-]?inf(?:inity)?$/i.test(ascii)) return ascii.startsWith("-") ? -Infinity : Infinity;
  return null;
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

function daysSinceMonday(day: Date): number {
  return (day.getUTCDay() + 6) % 7;
}

/** ISO 8601 week number: a week belongs to the year that contains its Thursday. */
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (3 - daysSinceMonday(day)) * DAY_MS);
  const yearStart = new Date(thursday);
  yearStart.setUTCMonth(0, 1);
  return Math.floor((thursday.getTime() - yearStart.getTime()) / DAY_MS / 7) + 1;
}

const GEORGIAN = new RegExp("[\\u10d0-\\u10ff]");
const DIGRAPH = new RegExp("[\\u01c4-\\u01cc\\u01f1-\\u01f3]");
const IOTA_SUBSCRIPT = String.fromCodePoint(0x345);

/** Unicode titlecase of one character, which JavaScript has no built-in for. */
function titleChar(char: string): string {
  if (GEORGIAN.test(char)) return char; // has an uppercase but no titlecase
  const upper = char.toUpperCase();
  // The titlecase of a digraph such as U+01C6 directly follows its uppercase.
  if (DIGRAPH.test(char)) return String.fromCodePoint(upper.codePointAt(0)! + 1);
  // Greek letters keep their iota subscript, which uppercasing turns into a full letter.
  const decomposed = char.normalize("NFD");
  if (decomposed.length > 1 && decomposed.endsWith(IOTA_SUBSCRIPT)) {
    const title = decomposed.slice(0, -1).toUpperCase().normalize("NFC") + IOTA_SUBSCRIPT;
    const composed = title.normalize("NFC");
    return composed.length === 1 ? composed : title;
  }
  // Ligatures and the German sharp s expand to several letters. Only the first is capitalized.
  return /^\p{Lu}./u.test(upper) ? upper.charAt(0) + upper.slice(1).toLowerCase() : upper;
}

const CAPITAL_SIGMA = String.fromCodePoint(0x3a3);
const SMALL_SIGMA = String.fromCodePoint(0x3c3);
const FINAL_SIGMA = String.fromCodePoint(0x3c2);

/** Capitalizes every letter that does not follow a letter, so `o'brien` becomes `O'Brien`. */
function titleCase(text: string): string {
  let result = "";
  let rest = text;
  let afterCased = false;
  for (const char of text) {
    rest = rest.slice(char.length);
    if (!afterCased) {
      result += titleChar(char);
    } else if (char === CAPITAL_SIGMA) {
      const wordContinues = /^\p{Case_Ignorable}*(?!\p{Case_Ignorable})\p{Cased}/u.test(rest);
      result += wordContinues ? SMALL_SIGMA : FINAL_SIGMA;
    } else {
      result += char.toLowerCase();
    }
    afterCased = /\p{Cased}/u.test(char);
  }
  return result;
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

/** Orders by code point. The `<` operator orders by UTF-16 unit, which puts emoji before U+E000. */
function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < left.length && i < right.length; i++) {
    if (left[i] !== right[i]) return left[i].codePointAt(0)! - right[i].codePointAt(0)!;
  }
  return left.length - right.length;
}

/** One decimal, with exact ties going to the even digit. `toFixed` rounds them away from zero. */
function formatHours(hours: number): string {
  if (Number.isNaN(hours)) return "nan";
  const size = Math.abs(hours);
  let digits: string;
  if (size === Infinity) digits = "inf";
  else if (size >= 1e21) digits = `${BigInt(size)}.0`; // `toFixed` switches to exponents here
  else if (size % 1 === 0.25) digits = `${Math.trunc(size)}.2`; // the one tie `toFixed` rounds to odd
  else digits = size.toFixed(1);
  return hours < 0 ? `-${digits}` : digits;
}

/** Pads to 12 code points. `padEnd` counts an emoji as two. */
function padName(name: string): string {
  return name + " ".repeat(Math.max(0, 12 - [...name].length));
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = [...weeks.get(week)!].sort(([nameA, a], [nameB, b]) => {
      if (a.hours === b.hours) return compareText(nameA.toLowerCase(), nameB.toLowerCase());
      return a.hours > b.hours ? -1 : a.hours < b.hours ? 1 : 0;
    });
    for (const [name, { hours, projects }] of people) {
      total += hours; // in printed order, because the order changes the rounding error
      const projectList = [...projects].sort(compareText).join(", ");
      out.push(`  ${padName(name)} ${formatHours(hours).padStart(5)}  ${projectList}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Invalid UTF-8 fails the run instead of putting replacement characters in the report.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
