import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

const DAY_MS = 86_400_000;

// Not just \n: timeclock exports also contain form feeds, lone \r and U+2028.
const LINE_BREAK = new RegExp("\\r\\n|[\\n-\\r\\x1c-\\x1e\\x85\\u2028\\u2029]");

// Unlike String.prototype.trim, this keeps a byte order mark, so a BOM makes the first line's
// date invalid and the line is counted as skipped rather than silently accepted.
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const OUTER_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");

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
    if (day === null || hours === null) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

/** Reads YYYY-MM-DD, YYYYMMDD, or an ISO week date such as 2026-W02-1; null if it is not a real day. */
function parseDay(text: string): Date | null {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const iso = `${calendar[1]}-${calendar[3]}-${calendar[4]}`;
    const day = new Date(`${iso}T00:00:00Z`);
    // The round trip rejects days such as February 30 that Date may roll into the next month.
    const real = !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === iso;
    return real && calendar[1] !== "0000" ? day : null;
  }
  const weekDate = /^(\d{4})(-?)W(\d\d)(?:\2([1-7]))?$/.exec(text);
  if (weekDate) {
    const [, year, , week, weekday = "1"] = weekDate;
    if (year === "0000") return null;
    // January 4 is always in week 1.
    const january4 = new Date(`${year}-01-04T00:00:00Z`);
    const offset = (Number(week) - 1) * 7 + Number(weekday) - isoWeekday(january4);
    const day = new Date(january4.getTime() + offset * DAY_MS);
    return weekOf(day) === Number(week) && day.getUTCFullYear() <= 9999 ? day : null;
  }
  return null;
}

/** Reads a decimal number, in any script's digits, or inf/nan; null for anything else, including "". */
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, (digit) => String(digitValue(digit)));
  const special = /^([+-]?)(?:(inf(?:inity)?)|nan)$/i.exec(ascii);
  if (special) return special[2] ? (special[1] === "-" ? -Infinity : Infinity) : NaN;
  const digits = "\\d(?:_?\\d)*";
  const decimal = new RegExp(`^[+-]?(?:${digits}(?:\\.(?:${digits})?)?|\\.${digits})(?:e[+-]?${digits})?$`, "i");
  return decimal.test(ascii) ? Number(ascii.replaceAll("_", "")) : null;
}

/** Unicode lays decimal digits out in consecutive runs of ten, each starting at zero. */
function digitValue(digit: string): number {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return (code - start) % 10;
}

function isoWeekday(day: Date): number {
  return day.getUTCDay() || 7;
}

/** The ISO 8601 week number: weeks start on Monday and belong to the year holding their Thursday. */
function weekOf(day: Date): number {
  const thursday = new Date(day.getTime() + (4 - isoWeekday(day)) * DAY_MS);
  const newYear = new Date(thursday);
  newYear.setUTCMonth(0, 1);
  return Math.floor((thursday.getTime() - newYear.getTime()) / DAY_MS / 7) + 1;
}

/** Capitalizes each run of letters, so "data-eng" is "Data-Eng" and "o'brien" is "O'Brien". */
function titleCase(text: string): string {
  return text
    .replace(/(?<=\p{Cased}\p{Case_Ignorable}*)Σ(?!\p{Case_Ignorable}*\p{Cased})/gu, "ς")
    .replace(/\p{Cased}+/gu, (run) => {
      const [first, ...rest] = run;
      return titleLetter(first) + rest.map((letter) => letter.toLowerCase()).join("");
    });
}

/** Titlecases one letter. It differs from uppercase only for letters that stand for several. */
function titleLetter(letter: string): string {
  const digraph = ["Ǆǅǆ", "Ǉǈǉ", "Ǌǋǌ", "Ǳǲǳ"].find((forms) => forms.includes(letter));
  if (digraph) return digraph[1];
  const upper = letter.toUpperCase();
  const [first, ...rest] = upper;
  // Modern Georgian capitals (U+1C90 to U+1CBF) are only for all-caps text, never for titles.
  if (first >= "Ა" && first <= "Ჿ") return letter;
  if (/\p{Script=Greek}/u.test(letter) && rest.at(-1) === "Ι") {
    // An iota subscript (U+0345) stays a subscript instead of becoming a full letter.
    const subscripted = [first, ...rest.slice(0, -1), String.fromCharCode(0x345)].join("");
    return rest.length === 1 ? subscripted.normalize("NFC") : subscripted;
  }
  // "ß" becomes "Ss", but in "ŉ" the letter follows an apostrophe and stays a capital.
  return /\p{Cased}/u.test(first) ? first + rest.join("").toLowerCase() : upper;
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

/** Orders by code point. The default sort and `<` order by UTF-16 unit, which misplaces emoji. */
function compareText(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  for (let i = 0; i < left.length && i < right.length; i++) {
    if (left[i] !== right[i]) return left[i].codePointAt(0)! - right[i].codePointAt(0)!;
  }
  return left.length - right.length;
}

function compareSlots([nameA, a]: [string, Slot], [nameB, b]: [string, Slot]): number {
  if (a.hours !== b.hours) return a.hours > b.hours ? -1 : a.hours < b.hours ? 1 : 0;
  return compareText(nameA.toLowerCase(), nameB.toLowerCase());
}

/** Formats with one decimal, rounding ties to even: 8.25 is "8.2", where toFixed gives "8.3". */
function oneDecimal(value: number): string {
  if (Number.isNaN(value)) return "nan";
  const sign = value < 0 ? "-" : "";
  const size = Math.abs(value);
  if (size === Infinity) return `${sign}inf`;
  if (size >= 1e21) return `${sign}${BigInt(size)}.0`; // toFixed switches to exponents here
  // .25 and .75 are the only fractions exactly halfway between tenths, and toFixed gets .75 right.
  return sign + (size % 1 === 0.25 ? `${Math.trunc(size)}.2` : size.toFixed(1));
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    for (const [name, { hours, projects }] of [...weeks.get(week)!].sort(compareSlots)) {
      total += hours; // in printed order, since the order of float additions can change the last digit
      const paddedName = name + " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${paddedName} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(compareText).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 instead of mailing replacement characters, and keep a BOM (see strip).
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const { entries, skipped } = parse(decoder.decode(readFileSync(process.argv[2] ?? 0)));
  process.stdout.write(render(summarize(entries), skipped));
}
