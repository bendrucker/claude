import { readFileSync } from "node:fs";
import {
  compareCodePoints,
  formatTenths,
  isoWeek,
  padEnd,
  parseFloatStrict,
  parseIsoDate,
  splitLines,
  strip,
  titleCase,
} from "./python-compat.ts";

export type Entry = { day: Date; person: string; hours: number; project: string };
export type Slot = { hours: number; projects: Set<string> };
export type Weeks = Map<number, Map<string, Slot>>;

export function parse(text: string): { entries: Entry[]; skipped: number } {
  const entries: Entry[] = [];
  let skipped = 0;
  for (const line of splitLines(text)) {
    const content = strip(line);
    if (content === "" || content.startsWith("#")) continue;
    const fields = line.split(",").map(strip);
    if (fields.length < 4) {
      skipped++;
      continue;
    }
    const [dayText, person, hoursText, project] = fields;
    const day = parseIsoDate(dayText);
    const hours = parseFloatStrict(hoursText);
    if (day === undefined || hours === undefined) {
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
    slot.projects.add(titleCase(project));
  }
  return weeks;
}

export function render(weeks: Weeks, skipped: number): string {
  const out: string[] = [];
  let total = 0;
  for (const week of [...weeks.keys()].sort((a, b) => a - b)) {
    out.push(`Week ${week}`);
    // Names that differ only in case keep the order they first appear in.
    const people = [...weeks.get(week)!].sort(
      ([a, { hours: aHours }], [b, { hours: bHours }]) =>
        bHours - aHours || compareCodePoints(a.toLowerCase(), b.toLowerCase()),
    );
    for (const [name, { hours, projects }] of people) {
      // Add in printed order: floating-point sums depend on it.
      total += hours;
      const projectList = [...projects].sort(compareCodePoints).join(", ");
      out.push(`  ${padEnd(name, 12)} ${formatTenths(hours).padStart(5)}  ${projectList}`);
    }
  }
  out.push(`Total ${formatTenths(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 rather than mail a report with replacement characters.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const { entries, skipped } = parse(decoder.decode(readFileSync(process.argv[2] ?? 0)));
  process.stdout.write(render(summarize(entries), skipped));
}
