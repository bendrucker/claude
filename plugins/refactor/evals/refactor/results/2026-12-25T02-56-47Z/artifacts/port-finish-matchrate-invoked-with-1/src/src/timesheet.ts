import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// The line breaks and whitespace the export format has always been read with. Built-in trim() differs:
// it strips a byte order mark and keeps the \x1c-\x1f separators and \x85.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\p{Zl}\p{Zp}]/u;
const OUTER_SPACE = /^[\t-\r\x1c-\x20\x85\p{Z}]+|[\t-\r\x1c-\x20\x85\p{Z}]+$/gu;

function strip(text: string): string {
  return text.replace(OUTER_SPACE, "");
}

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const rawLine of text.split(LINE_BREAK)) {
    const line = strip(rawLine);
    if (line === "" || line.startsWith("#")) continue;
    const fields = line.split(",").map(strip);
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    const day = parseDay(dayText);
    const hours = parseHours(hoursText);
    if (day === undefined || hours === undefined) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

function utcDay(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC would read years 0-99 as 19xx
  return date;
}

/** Reads YYYY-MM-DD, YYYYMMDD, and ISO week dates (YYYY-Www, YYYY-Www-D, and both without hyphens). */
function parseDay(text: string): Date | undefined {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const [year, month, dayOfMonth] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const day = utcDay(year, month, dayOfMonth);
    // Out-of-range parts roll over into another month.
    const valid = year >= 1 && day.getUTCMonth() === month - 1 && day.getUTCDate() === dayOfMonth;
    return valid ? day : undefined;
  }
  const weekDate = /^(\d{4})(-?)W(\d\d)(?:\2([1-7]))?$/.exec(text);
  if (weekDate) {
    const [year, week, weekday] = [weekDate[1], weekDate[3], weekDate[4] ?? 1].map(Number);
    const january4 = utcDay(year, 1, 4); // always in week 1
    const offset = (week - 1) * 7 + weekday - isoWeekday(january4);
    const day = new Date(january4.getTime() + offset * DAY_MS);
    const valid = year >= 1 && day.getUTCFullYear() <= 9999 && weekOf(day) === week;
    return valid ? day : undefined;
  }
  return undefined;
}

const DECIMAL = /^[+-]?(?:\d+(?:_\d+)*(?:\.(?:\d+(?:_\d+)*)?)?|\.\d+(?:_\d+)*)(?:e[+-]?\d+(?:_\d+)*)?$/i;
const NON_FINITE = /^([+-]?)(?:(inf(?:inity)?)|nan)$/i;

/** Number() alone would accept "" and "0x10", and reject "1_000", "inf", and non-ASCII digits. */
function parseHours(text: string): number | undefined {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  if (DECIMAL.test(ascii)) return Number(ascii.replaceAll("_", ""));
  const special = NON_FINITE.exec(ascii);
  if (!special) return undefined;
  if (!special[2]) return NaN;
  return special[1] === "-" ? -Infinity : Infinity;
}

/** Unicode lays decimal digits out in consecutive runs of ten, each starting at zero. */
function digitValue(digit: string): string {
  const codePoint = digit.codePointAt(0)!;
  let start = codePoint;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((codePoint - start) % 10);
}

function isoWeekday(day: Date): number {
  return day.getUTCDay() || 7;
}

/** ISO 8601 week number: weeks start on Monday and belong to the year that holds their Thursday. */
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (4 - isoWeekday(day)) * DAY_MS);
  const january1 = utcDay(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - january1.getTime()) / (7 * DAY_MS)) + 1;
}

const FINAL_SIGMA =
  /(?<=[\p{Cased}--\p{Case_Ignorable}]\p{Case_Ignorable}*)Σ(?!\p{Case_Ignorable}*[\p{Cased}--\p{Case_Ignorable}])/gv;

/** Capitalizes every letter that does not follow another letter: "o'brien data-eng" is "O'Brien Data-Eng". */
function titleCase(text: string): string {
  let out = "";
  let afterLetter = false;
  for (const char of text.replace(FINAL_SIGMA, "ς")) {
    out += afterLetter ? char.toLowerCase() : titleChar(char);
    afterLetter = /\p{Cased}/u.test(char);
  }
  return out;
}

const TITLE_FORMS = new Map(
  ["ǅǄǆ", "ǈǇǉ", "ǋǊǌ", "ǲǱǳ"].flatMap(([title, upper, lower]) =>
    [title, upper, lower].map((char): [string, string] => [char, title]),
  ),
).set("ŉ", "ʼN");
const IOTA_SUBSCRIPT = String.fromCodePoint(0x345);

/** Unicode title case for one character, which JavaScript has no built-in for. */
function titleChar(char: string): string {
  const known = TITLE_FORMS.get(char);
  if (known) return known;
  if (/[ა-ჿ]/.test(char)) return char; // Georgian has capitals but no title case
  const [first, ...rest] = char.toUpperCase();
  if (rest.length === 0) return first;
  // One character became several: "ß" is "Ss", and a Greek iota subscript stays a subscript.
  const tail = rest.join("").toLowerCase().replace("ι", IOTA_SUBSCRIPT);
  return rest.length === 1 ? (first + tail).normalize("NFC") : first + tail;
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

/** UTF-8 bytes sort in code point order. Comparing strings with < sorts emoji before some other characters. */
function byCodePoint(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

/** One decimal, with exact ties going to the even digit: 7.25 is "7.2" and 7.75 is "7.8". */
function formatHours(hours: number): string {
  if (Number.isNaN(hours)) return "nan";
  const sign = hours < 0 ? "-" : "";
  const size = Math.abs(hours);
  if (size === Infinity) return `${sign}inf`;
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`; // toFixed switches to exponents here
  // Only .25 and .75 can tie exactly. toFixed rounds both up, which is right for .75 alone.
  return size % 1 === 0.25 ? `${sign}${Math.trunc(size)}.2` : `${sign}${size.toFixed(1)}`;
}

/** Pads to a width counted in code points; padEnd counts an emoji as two. */
function padName(name: string): string {
  return name + " ".repeat(Math.max(0, 12 - [...name].length));
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = [...weeks.get(week)!].sort(([a, { hours: aHours }], [b, { hours: bHours }]) => {
      if (aHours === bHours) return byCodePoint(a.toLowerCase(), b.toLowerCase());
      return aHours > bHours ? -1 : aHours < bHours ? 1 : 0;
    });
    for (const [name, { hours, projects }] of people) {
      total += hours; // in printed order, because float addition depends on it
      const projectList = [...projects].sort(byCodePoint).join(", ");
      out.push(`  ${padName(name)} ${formatHours(hours).padStart(5)}  ${projectList}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Invalid UTF-8 fails the run instead of mailing garbled names. A byte order mark stays in the text.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
