import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// Exports contain separators other than \n (U+2028 inside project names, for one); each ends a line.
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c-\\x1e\\x85\\u2028\\u2029]");

// String.prototype.trim also removes a byte order mark, which would change which rows are skipped.
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const EDGE_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");
const strip = (text: string): string => text.replace(EDGE_SPACE, "");

function calendarDay(year: string, month: string, day: string): Date | null {
  const iso = `${year}-${month}-${day}`;
  const date = new Date(`${iso}T00:00:00Z`);
  // Date rolls some impossible days, such as February 30, into the next month.
  if (year === "0000" || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null;
  return date;
}

function weekDay(year: string, week: number, weekday: number): Date | null {
  const jan4 = calendarDay(year, "01", "04");
  if (!jan4 || week < 1 || weekday < 1 || weekday > 7) return null;
  const monday = new Date(jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * DAY_MS + (week - 1) * 7 * DAY_MS);
  // Only long years have a week 53.
  if (week > 53 || weekOf(monday) !== week) return null;
  const date = new Date(monday.getTime() + (weekday - 1) * DAY_MS);
  return date.getUTCFullYear() > 9999 ? null : date;
}

// Accepts what Python's date.fromisoformat does: 2026-01-05, 20260105, 2026-W02-1, 2026W021, and a
// week without a day. It ignores two trailing bytes after the compact forms.
const TWO_BYTES = "(?:[\\0-\\x7f]{2}|[\\x80-\\u07ff])?";
const CALENDAR_DATE = new RegExp(`^(\\d{4})(?:-(\\d\\d)-(\\d\\d)|(\\d\\d)(\\d\\d)${TWO_BYTES})$`);
const WEEK_DATE = new RegExp(`^(\\d{4})(?:-W(\\d\\d)(?:-(\\d))?|W(\\d\\d)(?:(\\d)${TWO_BYTES})?)$`);

function parseDay(text: string): Date | null {
  const calendar = CALENDAR_DATE.exec(text);
  if (calendar) return calendarDay(calendar[1], calendar[2] ?? calendar[4], calendar[3] ?? calendar[5]);
  const week = WEEK_DATE.exec(text);
  if (week) return weekDay(week[1], Number(week[2] ?? week[4]), Number(week[3] ?? week[5] ?? 1));
  return null;
}

const isDecimalDigit = (codePoint: number): boolean => /\p{Nd}/u.test(String.fromCodePoint(codePoint));

// Unicode lays out every decimal digit set as consecutive runs of zero to nine.
function asciiDigit(digit: string): string {
  const codePoint = digit.codePointAt(0)!;
  let offset = 0;
  while (isDecimalDigit(codePoint - offset - 1)) offset++;
  return String(offset % 10);
}

const DIGITS = "\\d+(?:_\\d+)*";
const DECIMAL = new RegExp(`^[+-]?(?:${DIGITS}\\.?(?:${DIGITS})?|\\.${DIGITS})(?:e[+-]?${DIGITS})?$`, "i");

// Number() reads "" as 0 and "0x10" as 16; neither is a valid hours field.
function parseHours(raw: string): number | null {
  const text = raw.replace(/\p{Nd}/gu, asciiDigit);
  if (DECIMAL.test(text)) return Number(text.replaceAll("_", ""));
  if (/^[+-]?inf(?:inity)?$/i.test(text)) return text.startsWith("-") ? -Infinity : Infinity;
  if (/^[+-]?nan$/i.test(text)) return NaN;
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

// ISO 8601: weeks start on Monday and belong to the year that contains their Thursday.
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (3 - ((day.getUTCDay() + 6) % 7)) * DAY_MS);
  const yearStart = new Date(thursday);
  yearStart.setUTCMonth(0, 1);
  return Math.floor((thursday.getTime() - yearStart.getTime()) / (7 * DAY_MS)) + 1;
}

const DIGRAPHS: Record<string, string> = { Ǆ: "ǅ", Ǉ: "ǈ", Ǌ: "ǋ", Ǳ: "ǲ" };

const IOTA_SUBSCRIPT = String.fromCodePoint(0x345);

// Unicode title case, which differs from upper case for a few letters.
function titleLetter(letter: string): string {
  if (/[ა-ჿ]/.test(letter)) return letter;
  if (letter === "ŉ") return "ʼN";
  const decomposed = letter.normalize("NFD");
  // Greek iota subscript stays a subscript instead of becoming a second letter.
  if (decomposed.length > 1 && decomposed.endsWith(IOTA_SUBSCRIPT)) {
    const base = decomposed.slice(0, -1).toUpperCase().normalize("NFC");
    const composed = (base + IOTA_SUBSCRIPT).normalize("NFC");
    return composed.length === 1 ? composed : base + IOTA_SUBSCRIPT;
  }
  const upper = letter.toUpperCase();
  if (DIGRAPHS[upper]) return DIGRAPHS[upper];
  const [first, ...rest] = upper;
  return first + rest.join("").toLowerCase();
}

// Capitalizes after anything that is not a letter, so "data-eng" is "Data-Eng" and "3d" is "3D".
function titleCase(text: string): string {
  let out = "";
  let afterLetter = false;
  let index = 0;
  for (const letter of text) {
    if (!afterLetter) out += titleLetter(letter);
    else if (letter === "Σ") out += isFinalSigma(text, index) ? "ς" : "σ";
    else out += letter.toLowerCase();
    afterLetter = /\p{Cased}/u.test(letter);
    index += letter.length;
  }
  return out;
}

function isFinalSigma(text: string, index: number): boolean {
  return (
    /\p{Cased}\p{Case_Ignorable}*$/u.test(text.slice(0, index)) &&
    !/^\p{Case_Ignorable}*\p{Cased}/u.test(text.slice(index + 1))
  );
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

// UTF-8 bytes sort in code point order; the default sort puts emoji before U+E000 to U+FFFF.
const byCodePoint = (a: string, b: string): number => Buffer.compare(Buffer.from(a), Buffer.from(b));

// One decimal, with exact ties going to the even digit: 0.25 is "0.2" and 0.75 is "0.8".
function formatHours(hours: number): string {
  if (Number.isNaN(hours)) return "nan";
  if (!Number.isFinite(hours)) return hours < 0 ? "-inf" : "inf";
  if (Math.abs(hours) >= 1e21) return `${BigInt(hours)}.0`;
  // toFixed rounds ties away from zero, which is only wrong when the tie is .25.
  if (Math.abs(hours) % 1 === 0.25) return hours.toFixed(2).slice(0, -1);
  return hours.toFixed(1);
}

function padName(name: string, width: number): string {
  return name + " ".repeat(Math.max(0, width - [...name].length));
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = [...weeks.get(week)!].sort(([a, { hours: aHours }], [b, { hours: bHours }]) => {
      if (aHours === bHours) return byCodePoint(a.toLowerCase(), b.toLowerCase());
      // NaN hours are neither more nor less than anything, so they keep their input order.
      if (aHours > bHours) return -1;
      return aHours < bHours ? 1 : 0;
    });
    for (const [name, { hours, projects }] of people) {
      // Added in printed order, because the order of float additions can change the last digit.
      total += hours;
      const list = [...projects].sort(byCodePoint).join(", ");
      out.push(`  ${padName(name, 12)} ${formatHours(hours).padStart(5)}  ${list}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on a corrupt export instead of mailing replacement characters, and keep any byte order mark.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
