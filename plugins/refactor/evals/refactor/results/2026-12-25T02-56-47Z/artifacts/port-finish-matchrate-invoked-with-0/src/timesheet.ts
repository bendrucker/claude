import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// The export format is defined by what the original Python summary accepted, so line breaks and
// whitespace follow str.splitlines and str.strip. Unlike trim(), strip keeps a byte order mark.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\p{Zl}\p{Zp}]/u;
const OUTER_SPACE = /^[\p{White_Space}\x1c-\x1f]+|[\p{White_Space}\x1c-\x1f]+$/gu;

function strip(text: string): string {
  return text.replace(OUTER_SPACE, "");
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
    if (day === undefined || hours === undefined) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

/** Parses YYYY-MM-DD, YYYYMMDD, YYYY-Www[-D], or YYYYWww[D], rejecting days that do not exist. */
function parseDay(text: string): Date | undefined {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const iso = `${calendar[1]}-${calendar[3]}-${calendar[4]}`;
    const day = new Date(`${iso}T00:00:00Z`);
    // Date may roll 02-29 over to 03-01, so check that the day survives a round trip.
    const exists = !Number.isNaN(day.getTime()) && day.toISOString().startsWith(iso);
    return exists && day.getUTCFullYear() >= 1 ? day : undefined;
  }
  const weekDate = /^(\d{4})(-?)W(\d\d)(?:\2([1-7]))?$/.exec(text);
  if (weekDate) {
    const week = Number(weekDate[3]);
    const january4 = new Date(`${weekDate[1]}-01-04T00:00:00Z`);
    const monday = january4.getTime() - (isoWeekday(january4) - 1) * DAY_MS;
    const day = new Date(monday + ((week - 1) * 7 + Number(weekDate[4] ?? 1) - 1) * DAY_MS);
    const year = day.getUTCFullYear();
    return weekDate[1] !== "0000" && weekOf(day) === week && year >= 1 && year <= 9999 ? day : undefined;
  }
  return undefined;
}

/** Parses a decimal number in any script's digits. Number() alone would accept "" and "0x10". */
function parseHours(text: string): number | undefined {
  const ascii = text.replace(/\p{Nd}/gu, digitValue);
  const special = /^([+-]?)(?:(inf|infinity)|nan)$/i.exec(ascii);
  if (special) {
    if (!special[2]) return Number.NaN;
    return special[1] === "-" ? -Infinity : Infinity;
  }
  if (!/^[+-]?(?:\d+(?:_\d+)*(?:\.(?:\d+(?:_\d+)*)?)?|\.\d+(?:_\d+)*)(?:e[+-]?\d+(?:_\d+)*)?$/i.test(ascii)) {
    return undefined;
  }
  return Number(ascii.replaceAll("_", ""));
}

/** Unicode encodes each script's digits as consecutive runs of 0 to 9. */
function digitValue(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

function isoWeekday(day: Date): number {
  return day.getUTCDay() || 7;
}

/** ISO 8601 week number: weeks start on Monday and belong to the year that holds their Thursday. */
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (4 - isoWeekday(day)) * DAY_MS);
  const january1 = new Date(thursday);
  january1.setUTCMonth(0, 1);
  return Math.floor((thursday.getTime() - january1.getTime()) / DAY_MS / 7) + 1;
}

/** Capitalizes every letter that does not follow a letter: "data-eng" becomes "Data-Eng". */
function titleCase(text: string): string {
  // Lowercase the whole string so a Greek capital sigma sees its neighbors, then walk it in step.
  const lower = text.toLowerCase();
  let at = 0;
  let afterLetter = false;
  let out = "";
  for (const char of text) {
    const end = at + char.toLowerCase().length;
    out += afterLetter ? lower.slice(at, end) : titleChar(char);
    at = end;
    afterLetter = /\p{Cased}/u.test(char);
  }
  return out;
}

const DIGRAPHS: Record<string, string> = { Ǆ: "ǅ", Ǉ: "ǈ", Ǌ: "ǋ", Ǳ: "ǲ" };

const IOTA_SUBSCRIPT = String.fromCodePoint(0x345);

/** Unicode titlecase, which differs from uppercase for the characters handled here. */
function titleChar(char: string): string {
  if (/[ა-ჿ]/.test(char)) return char;
  const upper = char.toUpperCase();
  if (/[ßևﬀ-ﬗ]/.test(char)) return upper.charAt(0) + upper.slice(1).toLowerCase();
  const decomposed = char.normalize("NFD");
  if (decomposed.length > 1 && decomposed.endsWith(IOTA_SUBSCRIPT)) {
    const title = decomposed.slice(0, -1).normalize("NFC").toUpperCase() + IOTA_SUBSCRIPT;
    const composed = title.normalize("NFC");
    return composed.length === 1 ? composed : title;
  }
  return DIGRAPHS[upper] ?? upper;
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

/** Orders by code point, independent of locale. UTF-8 bytes sort that way; UTF-16 units do not. */
function compareText(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

function compareSlots([nameA, a]: [string, Slot], [nameB, b]: [string, Slot]): number {
  if (a.hours === b.hours) return compareText(nameA.toLowerCase(), nameB.toLowerCase());
  if (a.hours > b.hours) return -1;
  return a.hours < b.hours ? 1 : 0;
}

/** Formats to one decimal, rounding exact ties to even: 0.25 is "0.2", where toFixed gives "0.3". */
function formatHours(hours: number): string {
  if (Number.isNaN(hours)) return "nan";
  const sign = hours < 0 ? "-" : "";
  const size = Math.abs(hours);
  if (size === Infinity) return `${sign}inf`;
  // toFixed switches to exponent notation at 1e21.
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`;
  // The only one-decimal ties a double can hold end in .25 and .75, and toFixed rounds both up.
  if (size % 1 === 0.25) return `${sign}${Math.floor(size)}.2`;
  return sign + size.toFixed(1);
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    for (const [person, { hours, projects }] of [...weeks.get(week)!].sort(compareSlots)) {
      total += hours;
      // Pad by code point; padEnd counts an emoji as two.
      const name = person + " ".repeat(Math.max(0, 12 - [...person].length));
      out.push(`  ${name} ${formatHours(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${formatHours(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 instead of mailing replacement characters, and keep a byte order mark.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
