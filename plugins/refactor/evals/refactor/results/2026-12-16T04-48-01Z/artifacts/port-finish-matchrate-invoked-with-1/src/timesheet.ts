// Port of legacy/timesheet.py. The Python version is the reference: every helper
// below mirrors the Python builtin it replaces (str.strip, str.splitlines,
// date.fromisoformat, float, str.title, str.lower ordering, format(".1f")), so the
// nightly mail is byte-identical for the same export.
export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// Characters Python's str.isspace() accepts (differs from JS trim: adds \x1c-\x1f
// and \x85, and does not strip a BOM).
const PY_SPACE = "\\t\\n\\v\\f\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const LEADING_SPACE = new RegExp(`^[${PY_SPACE}]+`);
const TRAILING_SPACE = new RegExp(`[${PY_SPACE}]+$`);
const lstrip = (s: string): string => s.replace(LEADING_SPACE, "");
const strip = (s: string): string => lstrip(s).replace(TRAILING_SPACE, "");

// str.splitlines() boundaries. A trailing empty piece is dropped, as in Python.
const LINE_BREAK = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c\\x1d\\x1e\\x85\\u2028\\u2029]");
function splitlines(text: string): string[] {
  const lines = text.split(LINE_BREAK);
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

// --- date.fromisoformat (CPython 3.14 C implementation) ---------------------

const MINYEAR = 1;
const MAXYEAR = 9999;
const isLeap = (y: number): boolean => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const daysInMonth = (y: number, m: number): number => (m === 2 && isLeap(y) ? 29 : DAYS_IN_MONTH[m - 1]);

// Proleptic Gregorian ordinal, 0001-01-01 is day 1 (matches date.toordinal()).
function toOrdinal(y: number, m: number, d: number): number {
  const py = y - 1;
  let days = py * 365 + Math.floor(py / 4) - Math.floor(py / 100) + Math.floor(py / 400);
  for (let i = 1; i < m; i++) days += daysInMonth(y, i);
  return days + d;
}

function fromOrdinal(n: number): [number, number, number] {
  let y = Math.floor((n - 1) / 365.2425) + 1;
  while (toOrdinal(y, 1, 1) > n) y--;
  while (toOrdinal(y + 1, 1, 1) <= n) y++;
  let rest = n - toOrdinal(y, 1, 1);
  let m = 1;
  while (rest >= daysInMonth(y, m)) rest -= daysInMonth(y, m++);
  return [y, m, rest + 1];
}

// Monday = 0 ... Sunday = 6, as date.weekday().
const weekday = (ordinal: number): number => (ordinal + 6) % 7;

function isoWeek1Monday(year: number): number {
  const first = toOrdinal(year, 1, 1);
  const monday = first - weekday(first);
  return weekday(first) > 3 ? monday + 7 : monday;
}

class IsoFormatError extends Error {}

function readDigits(bytes: Uint8Array, at: number, count: number): number {
  let value = 0;
  for (let i = 0; i < count; i++) {
    const b = bytes[at + i];
    if (b === undefined || b < 0x30 || b > 0x39) throw new IsoFormatError();
    value = value * 10 + (b - 0x30);
  }
  return value;
}

const utf8 = new TextEncoder();

// Returns the date or null where Python raises ValueError. Like CPython, the length
// check is on UTF-8 bytes and trailing bytes after a complete date are ignored.
function fromIsoFormat(text: string): Date | null {
  const bytes = utf8.encode(text);
  const len = bytes.length;
  let year: number;
  let month: number;
  let day: number;
  try {
    if (len !== 7 && len !== 8 && len !== 10) throw new IsoFormatError();
    let p = 0;
    year = readDigits(bytes, p, 4);
    p += 4;
    const sep = bytes[p] === 0x2d;
    if (sep) p++;
    if (bytes[p] === 0x57 /* W */) {
      p++;
      const week = readDigits(bytes, p, 2);
      p += 2;
      let isoDay = 1;
      if (p < len) {
        if (sep && bytes[p++] !== 0x2d) throw new IsoFormatError();
        isoDay = readDigits(bytes, p, 1);
      }
      if (year < MINYEAR || year > MAXYEAR) throw new IsoFormatError();
      if (week <= 0 || week >= 53) {
        const first = weekday(toOrdinal(year, 1, 1));
        if (!(week === 53 && (first === 3 || (first === 2 && isLeap(year))))) throw new IsoFormatError();
      }
      if (isoDay <= 0 || isoDay >= 8) throw new IsoFormatError();
      [year, month, day] = fromOrdinal(isoWeek1Monday(year) + (week - 1) * 7 + isoDay - 1);
    } else {
      month = readDigits(bytes, p, 2);
      p += 2;
      if (sep && bytes[p++] !== 0x2d) throw new IsoFormatError();
      day = readDigits(bytes, p, 2);
    }
  } catch (error) {
    if (error instanceof IsoFormatError) return null;
    throw error;
  }
  if (year < MINYEAR || year > MAXYEAR || month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // setUTCFullYear keeps years 1..99 literal
  return date;
}

// date.isocalendar()[1]
function isoWeekNumber(day: Date): number {
  const y = day.getUTCFullYear();
  const ordinal = toOrdinal(y, day.getUTCMonth() + 1, day.getUTCDate());
  let start = isoWeek1Monday(y);
  if (ordinal < start) start = isoWeek1Monday(y - 1);
  else if (y < MAXYEAR && ordinal >= isoWeek1Monday(y + 1)) start = isoWeek1Monday(y + 1);
  return Math.floor((ordinal - start) / 7) + 1;
}

// --- float() -------------------------------------------------------------

const DECIMAL_DIGIT = /\p{Nd}/u;

// Python maps every Unicode decimal digit to its ASCII value before parsing.
// Nd digits come in contiguous 0-9 runs, so the value is the offset in the run.
function asciiDigit(cp: number): string {
  let start = cp;
  while (DECIMAL_DIGIT.test(String.fromCodePoint(start - 1))) start--;
  return String((cp - start) % 10);
}

const FLOAT_SYNTAX = /^[+-]?(?:(?:\d(?:_?\d)*(?:\.(?:\d(?:_?\d)*)?)?|\.\d(?:_?\d)*)(?:[eE][+-]?\d(?:_?\d)*)?|inf(?:inity)?|nan)$/i;

// Returns the parsed value or null where Python raises ValueError.
function pyFloat(text: string): number | null {
  let ascii = "";
  for (const ch of strip(text)) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x80) ascii += ch;
    else if (DECIMAL_DIGIT.test(ch)) ascii += asciiDigit(cp);
    else return null;
  }
  if (!FLOAT_SYNTAX.test(ascii)) return null;
  const body = ascii.replace(/^[+-]/, "").toLowerCase();
  const sign = ascii.startsWith("-") ? -1 : 1;
  if (body.startsWith("inf")) return sign * Infinity;
  if (body === "nan") return NaN;
  return Number(ascii.replaceAll("_", ""));
}

// --- str.title() / str.lower() -------------------------------------------

// Characters whose Python title-case differs from their upper-case
// (generated from Python 3.14, Unicode 16.0).
const TITLE_EXCEPTIONS: Record<number, string> = {"223":"Ss","452":"ǅ","453":"ǅ","454":"ǅ","455":"ǈ","456":"ǈ","457":"ǈ","458":"ǋ","459":"ǋ","460":"ǋ","497":"ǲ","498":"ǲ","499":"ǲ","1415":"Եւ","4304":"ა","4305":"ბ","4306":"გ","4307":"დ","4308":"ე","4309":"ვ","4310":"ზ","4311":"თ","4312":"ი","4313":"კ","4314":"ლ","4315":"მ","4316":"ნ","4317":"ო","4318":"პ","4319":"ჟ","4320":"რ","4321":"ს","4322":"ტ","4323":"უ","4324":"ფ","4325":"ქ","4326":"ღ","4327":"ყ","4328":"შ","4329":"ჩ","4330":"ც","4331":"ძ","4332":"წ","4333":"ჭ","4334":"ხ","4335":"ჯ","4336":"ჰ","4337":"ჱ","4338":"ჲ","4339":"ჳ","4340":"ჴ","4341":"ჵ","4342":"ჶ","4343":"ჷ","4344":"ჸ","4345":"ჹ","4346":"ჺ","4349":"ჽ","4350":"ჾ","4351":"ჿ","8064":"ᾈ","8065":"ᾉ","8066":"ᾊ","8067":"ᾋ","8068":"ᾌ","8069":"ᾍ","8070":"ᾎ","8071":"ᾏ","8072":"ᾈ","8073":"ᾉ","8074":"ᾊ","8075":"ᾋ","8076":"ᾌ","8077":"ᾍ","8078":"ᾎ","8079":"ᾏ","8080":"ᾘ","8081":"ᾙ","8082":"ᾚ","8083":"ᾛ","8084":"ᾜ","8085":"ᾝ","8086":"ᾞ","8087":"ᾟ","8088":"ᾘ","8089":"ᾙ","8090":"ᾚ","8091":"ᾛ","8092":"ᾜ","8093":"ᾝ","8094":"ᾞ","8095":"ᾟ","8096":"ᾨ","8097":"ᾩ","8098":"ᾪ","8099":"ᾫ","8100":"ᾬ","8101":"ᾭ","8102":"ᾮ","8103":"ᾯ","8104":"ᾨ","8105":"ᾩ","8106":"ᾪ","8107":"ᾫ","8108":"ᾬ","8109":"ᾭ","8110":"ᾮ","8111":"ᾯ","8114":"Ὰͅ","8115":"ᾼ","8116":"Άͅ","8119":"ᾼ͂","8124":"ᾼ","8130":"Ὴͅ","8131":"ῌ","8132":"Ήͅ","8135":"ῌ͂","8140":"ῌ","8178":"Ὼͅ","8179":"ῼ","8180":"Ώͅ","8183":"ῼ͂","8188":"ῼ","64256":"Ff","64257":"Fi","64258":"Fl","64259":"Ffi","64260":"Ffl","64261":"St","64262":"St","64275":"Մն","64276":"Մե","64277":"Մի","64278":"Վն","64279":"Մխ"};

const CASED = /\p{Cased}/u;
const CASE_IGNORABLE = /\p{Case_Ignorable}/u;

// Python lowers capital sigma to final sigma when it ends a word.
function lowerAt(chars: string[], i: number): string {
  if (chars[i] !== "Σ") return chars[i].toLowerCase();
  const casedAround = (from: number, step: number): boolean => {
    for (let j = from; j >= 0 && j < chars.length; j += step) {
      if (CASE_IGNORABLE.test(chars[j])) continue;
      return CASED.test(chars[j]);
    }
    return false;
  };
  return casedAround(i - 1, -1) && !casedAround(i + 1, 1) ? "ς" : "σ";
}

// str.title(): a cased character after a non-cased one is title-cased, the rest lowered.
function titleCase(text: string): string {
  const chars = [...text];
  let out = "";
  let previousCased = false;
  chars.forEach((ch, i) => {
    out += previousCased ? lowerAt(chars, i) : (TITLE_EXCEPTIONS[ch.codePointAt(0)!] ?? ch.toUpperCase());
    previousCased = CASED.test(ch);
  });
  return out;
}

// Python compares strings by code point; JS < compares UTF-16 units.
function compareCodePoints(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0)! - y[i].codePointAt(0)!;
    if (d !== 0) return d;
  }
  return x.length - y.length;
}

// --- format(x, "5.1f") ---------------------------------------------------

// Round-half-even on the exact binary value, as Python does. Only x.25 and x.75
// are exact ties at one decimal, and JS toFixed rounds those up.
function fixed1(x: number): string {
  if (Number.isNaN(x)) return "nan";
  const sign = x < 0 || Object.is(x, -0) ? "-" : "";
  const a = Math.abs(x);
  if (a === Infinity) return `${sign}inf`;
  if (a >= 1e21) return `${sign}${BigInt(a)}.0`;
  const quarters = a * 4;
  if (Number.isInteger(quarters) && quarters % 2 === 1) {
    let tenths = Math.floor(a * 10);
    if (tenths % 2 === 1) tenths++;
    return `${sign}${Math.floor(tenths / 10)}.${tenths % 10}`;
  }
  return `${sign}${a.toFixed(1)}`;
}

const codePointLength = (s: string): number => [...s].length;
const ljust = (s: string, width: number): string => s + " ".repeat(Math.max(0, width - codePointLength(s)));
const rjust = (s: string, width: number): string => " ".repeat(Math.max(0, width - codePointLength(s))) + s;

// --- the summary ---------------------------------------------------------

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of splitlines(text)) {
    if (strip(line) === "" || lstrip(line).startsWith("#")) continue;
    const fields = line.split(",").map(strip);
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    const day = fromIsoFormat(dayText);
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
    const week = isoWeekNumber(day);
    if (!weeks.has(week)) weeks.set(week, new Map());
    const people = weeks.get(week)!;
    if (!people.has(person)) people.set(person, { hours: 0, projects: new Set() });
    const slot = people.get(person)!;
    slot.hours += hours;
    slot.projects.add(titleCase(project));
  }
  return weeks;
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    // sorted(key=(-hours, name.lower())), stable on ties.
    const names = [...people.keys()].sort((a, b) => {
      const ha = people.get(a)!.hours;
      const hb = people.get(b)!.hours;
      if (ha !== hb) return hb < ha ? -1 : ha < hb ? 1 : 0;
      return compareCodePoints(a.toLowerCase(), b.toLowerCase());
    });
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      total += hours; // summed in print order, as Python does
      out.push(`  ${ljust(name, 12)} ${rjust(fixed1(hours), 5)}  ${[...projects].sort(compareCodePoints).join(", ")}`);
    }
  }
  out.push(`Total ${fixed1(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

async function readInput(path: string | undefined): Promise<string> {
  const bytes = path === undefined ? new Uint8Array(await Bun.stdin.arrayBuffer()) : await Bun.file(path).bytes();
  // Strict UTF-8 and keep a BOM, like open(..., encoding="utf-8"); then universal newlines.
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes).replace(/\r\n?/g, "\n");
}

if (import.meta.main) {
  const text = await readInput(process.argv[2]);
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
