import { readFileSync } from "node:fs";

// Port of legacy/timesheet.py. Every helper below reproduces a Python builtin
// (str.splitlines, str.strip, float(), date.fromisoformat, isocalendar,
// str.title, "%5.1f", code-point sorting) because the nightly report must stay
// byte-identical to the Python output.

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// str.splitlines() boundaries.
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c\\x1d\\x1e\\x85\\u2028\\u2029]");
// str.isspace() characters, which str.strip() removes.
const WS = "\\t\\n\\v\\f\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const STRIP = new RegExp(`^[${WS}]+|[${WS}]+$`, "g");
const LSTRIP = new RegExp(`^[${WS}]+`);
const strip = (s: string): string => s.replace(STRIP, "");

// float(): decimal or inf/nan, optional sign, underscores only between digits,
// any Unicode decimal digit.
const FLOAT = /^[+-]?(?:(?:\d(?:_?\d)*)?\.\d(?:_?\d)*|\d(?:_?\d)*\.?)(?:[eE][+-]?\d(?:_?\d)*)?$/;
const SPECIAL = /^[+-]?(?:inf|infinity|nan)$/i;
const ND = /\p{Nd}/u;

function asciiDigits(s: string): string {
  let out = "";
  for (const ch of s) {
    if (ch >= "0" && ch <= "9") out += ch;
    else if (ND.test(ch)) {
      // Nd characters come in aligned runs of ten starting at zero.
      let cp = ch.codePointAt(0)!;
      let value = 0;
      while (ND.test(String.fromCodePoint(cp - 1))) (cp--, value++);
      out += String(value % 10);
    } else out += ch;
  }
  return out;
}

// Returns null where float() raises ValueError.
export function pyFloat(text: string): number | null {
  const s = asciiDigits(strip(text));
  if (SPECIAL.test(s)) {
    if (/nan/i.test(s)) return NaN;
    return s.startsWith("-") ? -Infinity : Infinity;
  }
  if (!FLOAT.test(s)) return null;
  return Number(s.replace(/_/g, ""));
}

const DAY_MS = 86_400_000;

function utcDate(year: number, month: number, day: number): Date {
  const d = new Date(0);
  d.setUTCFullYear(year, month - 1, day);
  return d;
}

const isoWeekday = (d: Date): number => d.getUTCDay() || 7;

function hasWeek53(year: number): boolean {
  const jan1 = isoWeekday(utcDate(year, 1, 1));
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return jan1 === 4 || (leap && jan1 === 3);
}

// date.fromisoformat(): YYYY-MM-DD, YYYYMMDD, YYYY-Www[-D], YYYYWww[D].
export function parseIsoDate(text: string): Date | null {
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  if (m) {
    const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (year < 1 || month < 1 || month > 12 || day < 1) return null;
    const d = utcDate(year, month, day);
    return d.getUTCMonth() === month - 1 ? d : null;
  }
  m = /^(\d{4})-W(\d{2})(?:-(\d))?$/.exec(text) ?? /^(\d{4})W(\d{2})(\d)?$/.exec(text);
  if (m) {
    const [year, week, weekday] = [Number(m[1]), Number(m[2]), Number(m[3] ?? "1")];
    if (year < 1 || week < 1 || weekday < 1 || weekday > 7) return null;
    if (week > 52 && !(week === 53 && hasWeek53(year))) return null;
    const jan4 = utcDate(year, 1, 4);
    const d = new Date(jan4.getTime() + ((week - 1) * 7 + weekday - isoWeekday(jan4)) * DAY_MS);
    const y = d.getUTCFullYear();
    return y >= 1 && y <= 9999 ? d : null;
  }
  return null;
}

// date.isocalendar()[1]
export function isoWeek(day: Date): number {
  const thursday = new Date(day.getTime() + (4 - isoWeekday(day)) * DAY_MS);
  const jan1 = utcDate(thursday.getUTCFullYear(), 1, 1);
  return Math.floor((thursday.getTime() - jan1.getTime()) / DAY_MS / 7) + 1;
}

// Characters whose Python str.title() differs from toUpperCase(), generated from
// Python: each entry is the source character, its titlecase, then NUL.
const TITLE_TABLE =
  "ßSs\u0000Ǆǅ\u0000ǅǅ\u0000ǆǅ\u0000Ǉǈ\u0000ǈǈ\u0000ǉǈ\u0000Ǌǋ\u0000ǋǋ\u0000ǌǋ\u0000Ǳǲ\u0000ǲǲ\u0000ǳǲ\u0000ևԵւ\u0000აა\u0000ბბ\u0000გგ\u0000დდ\u0000ეე\u0000ვვ\u0000ზზ\u0000თთ\u0000იი\u0000კკ\u0000ლლ\u0000მმ\u0000ნნ\u0000ოო\u0000პპ\u0000ჟჟ\u0000რრ\u0000სს\u0000ტტ\u0000უუ\u0000ფფ\u0000ქქ\u0000ღღ\u0000ყყ\u0000შშ\u0000ჩჩ\u0000ცც\u0000ძძ\u0000წწ\u0000ჭჭ\u0000ხხ\u0000ჯჯ\u0000ჰჰ\u0000ჱჱ\u0000ჲჲ\u0000ჳჳ\u0000ჴჴ\u0000ჵჵ\u0000ჶჶ\u0000ჷჷ\u0000ჸჸ\u0000ჹჹ\u0000ჺჺ\u0000ჽჽ\u0000ჾჾ\u0000ჿჿ\u0000ᾀᾈ\u0000ᾁᾉ\u0000ᾂᾊ\u0000ᾃᾋ\u0000ᾄᾌ\u0000ᾅᾍ\u0000ᾆᾎ\u0000ᾇᾏ\u0000ᾈᾈ\u0000ᾉᾉ\u0000ᾊᾊ\u0000ᾋᾋ\u0000ᾌᾌ\u0000ᾍᾍ\u0000ᾎᾎ\u0000ᾏᾏ\u0000ᾐᾘ\u0000ᾑᾙ\u0000ᾒᾚ\u0000ᾓᾛ\u0000ᾔᾜ\u0000ᾕᾝ\u0000ᾖᾞ\u0000ᾗᾟ\u0000ᾘᾘ\u0000ᾙᾙ\u0000ᾚᾚ\u0000ᾛᾛ\u0000ᾜᾜ\u0000ᾝᾝ\u0000ᾞᾞ\u0000ᾟᾟ\u0000ᾠᾨ\u0000ᾡᾩ\u0000ᾢᾪ\u0000ᾣᾫ\u0000ᾤᾬ\u0000ᾥᾭ\u0000ᾦᾮ\u0000ᾧᾯ\u0000ᾨᾨ\u0000ᾩᾩ\u0000ᾪᾪ\u0000ᾫᾫ\u0000ᾬᾬ\u0000ᾭᾭ\u0000ᾮᾮ\u0000ᾯᾯ\u0000ᾲᾺͅ\u0000ᾳᾼ\u0000ᾴΆͅ\u0000ᾷᾼ͂\u0000ᾼᾼ\u0000ῂῊͅ\u0000ῃῌ\u0000ῄΉͅ\u0000ῇῌ͂\u0000ῌῌ\u0000ῲῺͅ\u0000ῳῼ\u0000ῴΏͅ\u0000ῷῼ͂\u0000ῼῼ\u0000ﬀFf\u0000ﬁFi\u0000ﬂFl\u0000ﬃFfi\u0000ﬄFfl\u0000ﬅSt\u0000ﬆSt\u0000ﬓՄն\u0000ﬔՄե\u0000ﬕՄի\u0000ﬖՎն\u0000ﬗՄխ\u0000";
const TITLE = new Map(
  TITLE_TABLE.split("\u0000")
    .filter(Boolean)
    .map((entry) => [entry[0], entry.slice(1)]),
);
const CASED = /\p{Cased}/u;

// str.title(): titlecase a character after an uncased one, lowercase it otherwise.
export function pyTitle(text: string): string {
  let out = "";
  let previousCased = false;
  for (const ch of text) {
    out += previousCased ? ch.toLowerCase() : (TITLE.get(ch) ?? ch.toUpperCase());
    previousCased = CASED.test(ch);
  }
  return out;
}

// Python str ordering compares code points; JS compares UTF-16 units.
function cmpCodePoints(a: string, b: string): number {
  const x = Array.from(a, (c) => c.codePointAt(0)!);
  const y = Array.from(b, (c) => c.codePointAt(0)!);
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i];
  return x.length - y.length;
}

// "%.1f": round half to even on the exact binary value, keep "-0.0", spell inf/nan.
export function fixed1(v: number): string {
  if (Number.isNaN(v)) return "nan";
  if (!Number.isFinite(v)) return v < 0 ? "-inf" : "inf";
  if (Math.abs(v) >= 1e21) return `${BigInt(v)}.0`;
  let s: string;
  const quarters = v * 4;
  if (Number.isInteger(quarters) && quarters % 2 !== 0) {
    // Exactly halfway between two tenths (toFixed rounds these away from zero).
    let r = Math.floor(v * 10);
    if (r % 2 !== 0) r += 1;
    s = (r / 10).toFixed(1);
    if (r === 0 && v < 0) s = "-0.0";
  } else {
    s = v.toFixed(1);
  }
  if (Object.is(v, -0)) s = "-0.0";
  return s;
}

const width = (s: string): number => Array.from(s).length;
const ljust = (s: string, n: number): string => s + " ".repeat(Math.max(0, n - width(s)));
const rjust = (s: string, n: number): string => " ".repeat(Math.max(0, n - width(s))) + s;

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of text.split(LINE_BREAK)) {
    if (strip(line) === "" || line.replace(LSTRIP, "").startsWith("#")) continue;
    const fields = line.split(",").map(strip);
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    const day = parseIsoDate(dayText);
    const hours = pyFloat(hoursText);
    if (day === null || hours === null) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

export function summarize(entries: Entry[]): Weeks {
  const weeks: Weeks = new Map();
  for (const { day, person, hours, project } of entries) {
    const week = isoWeek(day);
    if (!weeks.has(week)) weeks.set(week, new Map());
    const people = weeks.get(week)!;
    if (!people.has(person)) people.set(person, { hours: 0, projects: new Set() });
    const slot = people.get(person)!;
    slot.hours += hours;
    slot.projects.add(pyTitle(project));
  }
  return weeks;
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    // sorted(people, key=lambda p: (-hours, p.lower())), which is stable.
    const names = [...people.keys()].sort((a, b) => {
      const ka = -people.get(a)!.hours;
      const kb = -people.get(b)!.hours;
      if (ka < kb) return -1;
      if (ka > kb) return 1;
      if (ka === kb) return cmpCodePoints(a.toLowerCase(), b.toLowerCase());
      return 0;
    });
    // Python adds to the total in printed order, which affects float rounding.
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours;
      out.push(`  ${ljust(name, 12)} ${rjust(fixed1(hours), 5)}  ${[...projects].sort(cmpCodePoints).join(", ")}`);
    }
  }
  out.push(`Total ${fixed1(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Python opens the input as strict UTF-8, fails on invalid bytes, and keeps a BOM.
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
