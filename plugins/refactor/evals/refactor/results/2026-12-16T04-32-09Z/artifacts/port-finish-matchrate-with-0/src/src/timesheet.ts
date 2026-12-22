import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

// Python str.splitlines / str.strip / float / date.fromisoformat semantics, which the nightly output depends on.
const LINE_BREAK = /\r\n|[\n\v\f\r\x1c\x1d\x1e\x85\u2028\u2029]/;
const PY_SPACE = "\\t\\n\\v\\f\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const PY_STRIP = new RegExp(`^[${PY_SPACE}]+|[${PY_SPACE}]+$`, "g");
const pyStrip = (t: string): string => t.replace(PY_STRIP, "");

const DIGITS = "\\d+(?:_\\d+)*";
const PY_FLOAT = new RegExp(`^[+-]?(?:(?:${DIGITS})(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:e[+-]?${DIGITS})?$|^[+-]?(?:inf|infinity|nan)$`, "i");

// Python's float() accepts any Unicode decimal digit (e.g. fullwidth "７.５"); Nd blocks are runs of ten starting at zero.
function asciiDigits(text: string): string {
  return text.replace(/\p{Nd}/gu, (ch) => {
    let start = ch.codePointAt(0)!;
    while (/^\p{Nd}$/u.test(String.fromCodePoint(start - 1))) start--;
    return String((ch.codePointAt(0)! - start) % 10);
  });
}

function pyFloat(raw: string): number | null {
  const text = asciiDigits(raw);
  if (!PY_FLOAT.test(text)) return null;
  const t = text.replace(/_/g, "").toLowerCase();
  const sign = t.startsWith("-") ? -1 : 1;
  const bare = t.replace(/^[+-]/, "");
  if (bare === "inf" || bare === "infinity") return sign * Infinity;
  if (bare === "nan") return Number.NaN;
  return Number(t);
}

// Returns a UTC Date for YYYY-MM-DD, YYYYMMDD, YYYY-Www-D and YYYYWwwD; null when Python would reject it.
function pyDate(text: string): Date | null {
  let m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(text);
  if (m && (text.includes("-") ? /^\d{4}-\d{2}-\d{2}$/.test(text) : text.length === 8)) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (y < 1) return null;
    const date = new Date(Date.UTC(y, mo - 1, d));
    date.setUTCFullYear(y);
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
    return date;
  }
  m = /^(\d{4})-?W(\d{2})-?(\d)$/.exec(text);
  if (m && (text.includes("-") ? /^\d{4}-W\d{2}-\d$/.test(text) : /^\d{4}W\d{3}$/.test(text))) {
    const [y, w, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (y < 1 || w < 1 || w > 53 || d < 1 || d > 7) return null;
    const jan4 = new Date(Date.UTC(2000, 0, 4));
    jan4.setUTCFullYear(y);
    const monday = jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * 86_400_000;
    const date = new Date(monday + ((w - 1) * 7 + (d - 1)) * 86_400_000);
    const [isoYear, isoWeek] = isoWeekOf(date);
    return isoYear === y && isoWeek === w ? date : null;
  }
  return null;
}

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of text.split(LINE_BREAK)) {
    const stripped = pyStrip(line);
    if (stripped === "" || stripped.startsWith("#")) continue;
    const fields = line.split(",").map(pyStrip);
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    const day = pyDate(dayText);
    const hours = pyFloat(hoursText);
    if (day === null || hours === null) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

function isoWeekOf(day: Date): [number, number] {
  const thursday = new Date(day.getTime() + (3 - ((day.getUTCDay() + 6) % 7)) * 86_400_000);
  const start = new Date(thursday.getTime());
  start.setUTCMonth(0, 1);
  const dayOfYear = Math.round((thursday.getTime() - start.getTime()) / 86_400_000);
  return [thursday.getUTCFullYear(), Math.floor(dayOfYear / 7) + 1];
}

const weekOf = (day: Date): number => isoWeekOf(day)[1];

const DIGRAPHS: Record<string, string> = { Ǆ: "ǅ", ǆ: "ǅ", Ǉ: "ǈ", ǉ: "ǈ", Ǌ: "ǋ", ǌ: "ǋ", Ǳ: "ǲ", ǳ: "ǲ" };

// Unicode titlecase of one character: "ß" -> "Ss", "ǆ" -> "ǅ".
function titleChar(ch: string): string {
  if (DIGRAPHS[ch]) return DIGRAPHS[ch];
  const up = Array.from(ch.toUpperCase());
  return up.length > 1 ? up[0] + up.slice(1).join("").toLowerCase() : up[0];
}

// Python str.title(): a cased letter starts a new word unless the previous character was cased.
function titleCase(text: string): string {
  let previousCased = false;
  let out = "";
  for (const ch of text) {
    const cased = ch.toLowerCase() !== ch.toUpperCase() || /\p{Lt}/u.test(ch);
    out += previousCased ? ch.toLowerCase() : titleChar(ch);
    previousCased = cased;
  }
  return out;
}

const byCodePoint = (a: string, b: string): number => {
  const x = Array.from(a, (c) => c.codePointAt(0)!);
  const y = Array.from(b, (c) => c.codePointAt(0)!);
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i];
  return x.length - y.length;
};

// Python's f"{x:.1f}": round-half-even on exact value, inf/nan lowercase, keeps the sign of -0.0.
function fixed1(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x < 0 ? "-inf" : "inf";
  const negative = x < 0 || Object.is(x, -0);
  const a = Math.abs(x);
  let body: string;
  if (a >= 1e21) body = `${BigInt(a).toString()}.0`;
  else if (Number.isInteger(a * 4) && !Number.isInteger(a * 2)) {
    const k = Math.floor(a * 10);
    body = ((k % 2 === 0 ? k : k + 1) / 10).toFixed(1);
  } else body = a.toFixed(1);
  return negative ? `-${body}` : body;
}

const padEnd = (t: string, n: number): string => t + " ".repeat(Math.max(0, n - Array.from(t).length));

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
      total += hours;
      out.push(`  ${padEnd(name, 12)} ${fixed1(hours).padStart(5)}  ${[...projects].sort(byCodePoint).join(", ")}`);
    }
  }
  out.push(`Total ${fixed1(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
