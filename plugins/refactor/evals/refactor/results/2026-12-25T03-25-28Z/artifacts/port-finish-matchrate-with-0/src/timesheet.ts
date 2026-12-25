import { readFileSync } from "node:fs";
import {
  compareText,
  formatTenths,
  isoWeek,
  padRight,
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
    const people = weeks.get(week)!;
    const names = [...people.keys()].sort((a, b) => {
      const left = people.get(a)!.hours;
      const right = people.get(b)!.hours;
      if (left === right) return compareText(a.toLowerCase(), b.toLowerCase());
      // NaN is neither above nor below anything, so it keeps its place.
      return Number(right > left) - Number(right < left);
    });
    for (const name of names) {
      const { hours, projects } = people.get(name)!;
      // Summed in printed order: floating-point addition depends on it.
      total += hours;
      const projectList = [...projects].sort(compareText).join(", ");
      out.push(`  ${padRight(name, 12)} ${formatTenths(hours).padStart(5)}  ${projectList}`);
    }
  }
  out.push(`Total ${formatTenths(total)} hours, ${skipped} skipped`);
  return out.join("\n") + "\n";
}

if (import.meta.main) {
  // Fail on invalid UTF-8 rather than mail a report with replacement characters.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const text = decoder.decode(readFileSync(process.argv[2] ?? 0));
  const { entries, skipped } = parse(text);
  process.stdout.write(render(summarize(entries), skipped));
}
