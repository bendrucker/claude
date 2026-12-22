import { readFileSync } from "node:fs";
import {
  compareCodePoints,
  dateToOrdinal,
  isoWeekOf,
  ordinalToDate,
  pyDateFromIso,
  pyFixed1,
  pyFloat,
  pyLjust,
  pyLower,
  pySorted,
  pySplitlines,
  pyStrip,
  pyTitle,
} from "./pystr.ts";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of pySplitlines(text)) {
    if (pyStrip(line) === "" || pyStrip(line, false).startsWith("#")) continue;
    const fields = line.split(",").map((f) => pyStrip(f));
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    const ordinal = pyDateFromIso(dayText);
    const hours = pyFloat(hoursText);
    if (ordinal === undefined || hours === undefined) {
      skipped++;
      continue;
    }
    entries.push({ day: ordinalToDate(ordinal), person, hours, project });
  }
  return { entries, skipped };
}

export function summarize(entries: Entry[]): Weeks {
  const weeks: Weeks = new Map();
  for (const { day, person, hours, project } of entries) {
    const week = isoWeekOf(dateToOrdinal(day));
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
    // Python sorts by the key (-hours, name.lower()), comparing tuples with == then <.
    const keyed = [...people.keys()].map((name) => ({ name, neg: -people.get(name)!.hours, lower: pyLower(name) }));
    const sorted = pySorted(keyed, (a, b) => (a.neg === b.neg ? compareCodePoints(a.lower, b.lower) < 0 : a.neg < b.neg));
    for (const { name } of sorted) {
      const { hours, projects } = people.get(name)!;
      total += hours;
      out.push(`  ${pyLjust(name, 12)} ${pyFixed1(hours).padStart(5)}  ${[...projects].sort(compareCodePoints).join(", ")}`);
    }
  }
  out.push(`Total ${pyFixed1(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Like Python's open(encoding="utf-8"): keep a leading BOM, fail on invalid UTF-8.
  const bytes = readFileSync(process.argv[2] ?? 0);
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    process.stderr.write("UnicodeDecodeError: input is not valid UTF-8\n");
    process.exit(1);
  }
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
