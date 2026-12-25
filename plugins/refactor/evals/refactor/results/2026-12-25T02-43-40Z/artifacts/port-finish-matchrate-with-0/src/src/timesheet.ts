import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// Line breaks and whitespace as Python's str.splitlines() and str.strip() define them.
// JavaScript's trim() differs: it removes a byte order mark and keeps \x1c-\x1f and \x85.
// \p{Zl} and \p{Zp} are the Unicode line and paragraph separators.
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\p{Zl}\p{Zp}]/u;
const SPACE = "[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\p{Zl}\\p{Zp}\\u202f\\u205f\\u3000]";
const OUTER_SPACE = new RegExp(`^${SPACE}+|(?<!${SPACE})${SPACE}+$`, "gu");

function strip(text: string): string {
  return text.replace(OUTER_SPACE, "");
}

// Date.UTC() reads years 0-99 as 1900-1999, so set the year separately.
function utc(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

// Monday is 0.
function weekday(date: Date): number {
  return (date.getUTCDay() + 6) % 7;
}

// The ISO 8601 week, as date.isocalendar() counts it.
function weekOf(day: Date): number {
  const thursday = addDays(day, 3 - weekday(day));
  const start = utc(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - start.getTime()) / (7 * 86_400_000)) + 1;
}

// The forms date.fromisoformat() accepts: calendar and ISO week dates, with or without dashes.
function parseDay(text: string): Date | null {
  const calendar = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(text);
  if (calendar) {
    const [year, month, day] = [calendar[1], calendar[3], calendar[4]].map(Number);
    const date = utc(year, month, day);
    const valid = year >= 1 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
    return valid ? date : null;
  }
  const iso = /^(\d{4})(-?)W(\d\d)(?:\2(\d))?$/.exec(text);
  if (!iso) return null;
  const [year, week, day] = [iso[1], iso[3], iso[4] ?? "1"].map(Number);
  if (year < 1 || week < 1 || week > 53 || day < 1 || day > 7) return null;
  const january4 = utc(year, 1, 4);
  const monday = addDays(january4, (week - 1) * 7 - weekday(january4));
  // Week 53 exists only in some years.
  if (week === 53 && weekOf(monday) !== 53) return null;
  const date = addDays(monday, day - 1);
  return date.getUTCFullYear() <= 9999 ? date : null;
}

// Python's float() accepts any Unicode decimal digit. Each script's digits are a run of ten from zero.
function asciiDigit(digit: string): string {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((code - start) % 10);
}

const DIGITS = "\\d(?:_?\\d)*";
const DECIMAL = new RegExp(`^[+-]?(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?$`, "i");

// Number() is not float(): it reads "" as 0 and accepts "0x10", but rejects "1_000" and "inf".
function parseHours(text: string): number | null {
  const ascii = text.replace(/\p{Nd}/gu, asciiDigit);
  if (DECIMAL.test(ascii)) return Number(ascii.replaceAll("_", ""));
  const special = /^([+-]?)(inf|infinity|nan)$/i.exec(ascii);
  if (!special) return null;
  if (special[2].toLowerCase() === "nan") return NaN;
  return special[1] === "-" ? -Infinity : Infinity;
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

// Title case for one character, which is not always its upper case.
function titleChar(char: string): string {
  const code = char.codePointAt(0)!;
  // The Latin digraphs have their own title case letters, one per group of three.
  if (code >= 0x1c4 && code <= 0x1cc) return String.fromCodePoint(code - ((code - 0x1c4) % 3) + 1);
  if (code >= 0x1f1 && code <= 0x1f3) return "ǲ";
  // Georgian has upper case but no title case.
  if ((code >= 0x10d0 && code <= 0x10fa) || (code >= 0x10fd && code <= 0x10ff)) return char;
  // Greek with iota subscript title-cases to a single character.
  if (code >= 0x1f80 && code <= 0x1faf) return String.fromCodePoint(code | 8);
  if (code === 0x1fb3 || code === 0x1fc3 || code === 0x1ff3) return String.fromCodePoint(code + 9);
  if (code === 0x1fbc || code === 0x1fcc || code === 0x1ffc) return char;
  if (char === "ŉ") return "ʼN";
  // Characters with no single upper case letter, such as ß and the ligatures. A trailing capital
  // iota here stands for the iota subscript, which title case keeps as a combining mark.
  const [first, ...rest] = char.toUpperCase();
  return first + rest.join("").replace(/Ι$/, "ͅ").toLowerCase();
}

// Python's str.title(): a new word starts after any character without case, not only after a space.
function titleCase(text: string): string {
  let out = "";
  let afterCased = false;
  let index = 0;
  for (const char of text) {
    if (!afterCased) out += titleChar(char);
    else if (char !== "Σ") out += char.toLowerCase();
    // A sigma that ends a word has its own lower case form.
    else out += /^\p{Case_Ignorable}*\p{Cased}/u.test(text.slice(index + 1)) ? "σ" : "ς";
    afterCased = /\p{Cased}/u.test(char);
    index += char.length;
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

// Python orders strings by code point. The default sort and localeCompare() do not.
function byCodePoint(a: string, b: string): number {
  const left = Array.from(a, (c) => c.codePointAt(0)!);
  const right = Array.from(b, (c) => c.codePointAt(0)!);
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return left.length - right.length;
}

// Python's format(x, ".1f"). It rounds exact ties to even, where toFixed() rounds them up.
function oneDecimal(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  if (Math.abs(x) >= 1e21) return `${BigInt(x)}.0`; // toFixed() switches to exponents here.
  // Exact ties are the odd multiples of 0.25. Those with an even tenth must round toward zero.
  const tie = Number.isInteger(x * 4) && !Number.isInteger(x * 2);
  if (tie && Math.floor(Math.abs(x) * 10) % 2 === 0) return (x - Math.sign(x) * 0.05).toFixed(1);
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
      // Add in printed order: floating point sums depend on it.
      total += hours;
      const padding = " ".repeat(Math.max(0, 12 - [...name].length));
      out.push(`  ${name}${padding} ${oneDecimal(hours).padStart(5)}  ${[...projects].sort(byCodePoint).join(", ")}`);
    }
  }
  out.push(`Total ${oneDecimal(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 and keep a byte order mark, as the Python version does.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
