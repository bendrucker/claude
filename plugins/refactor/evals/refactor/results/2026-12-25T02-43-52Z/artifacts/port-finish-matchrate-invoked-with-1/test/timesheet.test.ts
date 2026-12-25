import { describe, expect, test } from "bun:test";
import { parse, render, summarize } from "../src/timesheet.ts";

const sample = [
  "# exported by timeclock",
  "2026-01-05, alice, 6, web",
  "2026-01-06, bob, 3.5, infra",
  "2026-01-06, alice, 2, infra",
  "",
].join("\n");

describe("parse", () => {
  test("skips comments and blank lines", () => {
    expect(parse(sample).entries).toHaveLength(3);
  });
  test("reads hours as numbers", () => {
    expect(parse(sample).entries[1].hours).toBe(3.5);
  });
  test("counts short lines as skipped", () => {
    expect(parse("2026-01-05, alice\n").skipped).toBe(1);
  });
  test("counts a bad date as skipped", () => {
    expect(parse("2026-13-40, alice, 2, web\n").skipped).toBe(1);
  });
  test("counts bad hours as skipped", () => {
    expect(parse("2026-01-05, alice, lots, web\n").skipped).toBe(1);
  });
});

describe("summarize", () => {
  test("groups by person", () => {
    const weeks = summarize(parse(sample).entries);
    const people = [...weeks.values()][0];
    expect(people.get("alice")!.hours).toBe(8);
  });
  test("collects projects", () => {
    const weeks = summarize(parse(sample).entries);
    expect([...[...weeks.values()][0].get("alice")!.projects].sort()).toEqual(["Infra", "Web"]);
  });
});

// Behavior carried over from the Python version that nightly finance mail came from
describe("compatibility", () => {
  const report = (text: string) => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped);
  };
  const row = (day: string, hours = "1", project = "web") => `${day}, p, ${hours}, ${project}`;

  test("numbers weeks by ISO 8601", () => {
    expect(report(row("2026-01-05"))).toStartWith("Week 2\n");
    expect(report(row("2027-01-01"))).toStartWith("Week 53\n");
  });
  test("skips dates that do not exist and empty hours", () => {
    expect(parse([row("2026-02-30"), row("2026-01-05", "")].join("\n")).skipped).toBe(2);
  });
  test("skips a line that starts with a byte order mark", () => {
    expect(parse(`\u{feff}${row("2026-01-05")}`).skipped).toBe(1);
  });
  test("ignores indented comments", () => {
    expect(parse("  # exported by timeclock").skipped).toBe(0);
  });
  test("splits lines on a lone CR and U+2028", () => {
    expect(parse(`${row("2026-01-05")}\r${row("2026-01-06")}\u{2028}redesign`)).toMatchObject({ skipped: 1 });
    expect(parse(`${row("2026-01-05")}\r${row("2026-01-06")}`).entries).toHaveLength(2);
  });
  test("rounds exact ties to even", () => {
    expect(report(row("2026-01-05", "2.25"))).toContain("  2.2  ");
    expect(report(row("2026-01-05", "2.75"))).toContain("  2.8  ");
  });
  test("capitalizes every part of a project name", () => {
    expect(report(row("2026-01-05", "1", "data-eng"))).toContain("Data-Eng");
  });
});

describe("render", () => {
  const { entries, skipped } = parse(sample);
  const out = render(summarize(entries), skipped);
  test("orders people by hours", () => {
    expect(out.indexOf("alice")).toBeLessThan(out.indexOf("bob"));
  });
  test("prints one decimal", () => {
    expect(out).toContain("  8.0");
  });
  test("ends with the total", () => {
    expect(out.trimEnd().split("\n").at(-1)).toBe("Total 11.5 hours, 0 skipped");
  });
});
