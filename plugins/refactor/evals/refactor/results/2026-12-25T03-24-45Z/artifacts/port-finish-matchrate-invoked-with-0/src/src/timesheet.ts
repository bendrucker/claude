import { readFileSync } from "node:fs";
import {
  compareStrings,
  fixed1,
  isoWeek,
  ljust,
  lower,
  lstrip,
  parseDate,
  parseFloatStrict,
  splitLines,
  strip,
  title,
} from "./python-compat.ts";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of splitLines(text)) {
    if (strip(line) === "" || lstrip(line).startsWith("#")) continue;
    const fields = line.split(",").map(strip);
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    const day = parseDate(dayText);
    const hours = parseFloatStrict(hoursText);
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
    // Keyed by week number alone, so the same week of two years is merged.
    const week = isoWeek(day);
    if (!weeks.has(week)) weeks.set(week, new Map());
    const people = weeks.get(week)!;
    if (!people.has(person)) people.set(person, { hours: 0, projects: new Set() });
    const slot = people.get(person)!;
    slot.hours += hours;
    slot.projects.add(title(project));
  }
  return weeks;
}

// Most hours first, then by name ignoring case.
function byHoursThenName([a, x]: [string, Slot], [b, y]: [string, Slot]): number {
  if (x.hours > y.hours) return -1;
  if (x.hours < y.hours) return 1;
  return compareStrings(lower(a), lower(b));
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    for (const [name, { hours, projects }] of [...weeks.get(week)!].sort(byHoursThenName)) {
      total += hours; // in print order: float addition is order-sensitive
      out.push(`  ${ljust(name, 12)} ${fixed1(hours).padStart(5)}  ${[...projects].sort(compareStrings).join(", ")}`);
    }
  }
  out.push(`Total ${fixed1(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  const bytes = readFileSync(process.argv[2] ?? 0);
  // Like Python: invalid UTF-8 is an error, and a byte order mark stays in the text.
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
