import { readFileSync } from "node:fs";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of text.split(/\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/)) {
    if (pyStrip(line) === "" || line.replace(PY_LSTRIP, "").startsWith("#")) continue;
    const fields = line.split(",").map(pyStrip);
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    const day = parseIsoDate(dayText);
    const hours = parsePyFloat(hoursText);
    if (day === null || hours === null) {
      skipped++;
      continue;
    }
    entries.push({ day, person, hours, project });
  }
  return { entries, skipped };
}

// Python date.fromisoformat (3.11+): YYYY-MM-DD, YYYYMMDD, and ISO week dates.
function parseIsoDate(text: string): Date | null {
  const build = (y: number, m: number, d: number): Date | null => {
    if (y < 1 || y > 9999) return null;
    const date = new Date(Date.UTC(2000, m - 1, d));
    date.setUTCFullYear(y, m - 1, d);
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null;
  };
  let m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(text);
  if (m && (text.includes("-") ? /^\d{4}-\d{2}-\d{2}$/.test(text) : true)) return build(+m[1], +m[2], +m[3]);
  m = /^(\d{4})-?W(\d{2})(?:-?(\d))?$/.exec(text);
  if (m) {
    const [year, week, dow] = [+m[1], +m[2], m[3] === undefined ? 1 : +m[3]];
    if (week < 1 || week > 53 || dow < 1 || dow > 7) return null;
    const jan4 = build(year, 1, 4);
    if (!jan4) return null;
    const monday1 = jan4.getTime() - ((jan4.getUTCDay() || 7) - 1) * 86_400_000;
    const date = new Date(monday1 + ((week - 1) * 7 + dow - 1) * 86_400_000);
    if (week === 53 && weekOf(date) !== 53) return null;
    return date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999 ? date : null;
  }
  return null;
}

// Python float(): underscores between digits, inf/infinity/nan, no hex/binary.
function parsePyFloat(text: string): number | null {
  // Python float() accepts any Unicode decimal digit; map them to ASCII first.
  const t = pyStrip(text).replace(/\p{Nd}/gu, (ch) => {
    let cp = ch.codePointAt(0)!, offset = 0;
    while (/^\p{Nd}$/u.test(String.fromCodePoint(cp - 1))) { cp--; offset++; }
    return String(offset % 10);
  });
  const lower = t.toLowerCase().replace(/^[+-]/, "");
  if (lower === "inf" || lower === "infinity") return t.startsWith("-") ? -Infinity : Infinity;
  if (lower === "nan") return NaN;
  const digits = "[0-9]+(?:_[0-9]+)*";
  const re = new RegExp(`^[+-]?(?:${digits}(?:\\.(?:${digits})?)?|\\.${digits})(?:[eE][+-]?${digits})?$`);
  if (!re.test(t)) return null;
  return Number(t.replaceAll("_", ""));
}

// Python str.strip() whitespace (differs from JS trim: no \ufeff, includes \x1c-\x1f and \x85).
const PY_WS = "\\t\\n\\v\\f\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const PY_STRIP = new RegExp(`^[${PY_WS}]+|[${PY_WS}]+$`, "g");
const PY_LSTRIP = new RegExp(`^[${PY_WS}]+`);
const pyStrip = (t: string): string => t.replace(PY_STRIP, "");

// Python str.ljust pads by code points, not UTF-16 units.
const ljust = (t: string, width: number): string => t + " ".repeat(Math.max(0, width - [...t].length));

function fmt1(n: number): string {
  if (Number.isNaN(n)) return "nan";
  if (!Number.isFinite(n)) return n < 0 ? "-inf" : "inf";
  // Python rounds exact ties half-to-even; toFixed rounds them up. With one decimal, the only
  // exactly representable tie that differs is x.25 (x.75 rounds up under both rules).
  const a = Math.abs(n);
  if (Number.isInteger(a * 4) && a * 4 - Math.floor(a) * 4 === 1) {
    return (n < 0 ? "-" : "") + (Math.floor(a * 10) / 10).toFixed(1);
  }
  return n.toFixed(1);
}

function cmp(a: string, b: string): number {
  const x = [...a], y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0)! - y[i].codePointAt(0)!;
    if (d) return d;
  }
  return x.length - y.length;
}

// ISO 8601 week number, matching Python's date.isocalendar()[1].
function weekOf(day: Date): number {
  const d = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - yearStart) / 86_400_000 + 1) / 7);
}

// Titlecase mappings that differ from uppercase (Unicode UnicodeData.txt titlecase column).
const TITLE_DIGRAPHS: Record<string, string> = {
  "\u01c4": "\u01c5", "\u01c5": "\u01c5", "\u01c6": "\u01c5",
  "\u01c7": "\u01c8", "\u01c8": "\u01c8", "\u01c9": "\u01c8",
  "\u01ca": "\u01cb", "\u01cb": "\u01cb", "\u01cc": "\u01cb",
  "\u01f1": "\u01f2", "\u01f2": "\u01f2", "\u01f3": "\u01f2",
};
const titleOf = (ch: string): string => {
  if (TITLE_DIGRAPHS[ch]) return TITLE_DIGRAPHS[ch];
  const up = ch.toUpperCase();
  const [first, ...rest] = [...up]; // e.g. ß -> "SS" -> "Ss"
  return first + rest.join("").toLowerCase();
};

// Python str.title(): titlecase a cased letter that follows an uncased one, lowercase the rest.
function titleCase(text: string): string {
  let prevCased = false;
  let out = "";
  for (const ch of text) {
    const cased = /^\p{Cased}$/u.test(ch);
    out += cased ? (prevCased ? ch.toLowerCase() : titleOf(ch)) : ch;
    prevCased = cased;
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

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort(
      (a, b) => {
        const [ha, hb] = [people.get(a)!.hours, people.get(b)!.hours];
        // Compare rather than subtract so equal infinities tie instead of producing NaN.
        return ha < hb ? 1 : ha > hb ? -1 : cmp(a.toLowerCase(), b.toLowerCase());
      },
    );
    for (const slot of people.values()) total += slot.hours;
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      out.push(`  ${ljust(name, 12)} ${fmt1(hours).padStart(5)}  ${[...projects].sort(cmp).join(", ")}`);
    }
  }
  out.push(`Total ${fmt1(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
