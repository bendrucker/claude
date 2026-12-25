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

// Expected values are what legacy/timesheet.py printed for the same input.
describe("matches the Python version", () => {
  const report = (text: string) => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped);
  };
  test("numbers weeks by ISO 8601", () => {
    expect(report("2027-01-01, a, 1, web\n")).toStartWith("Week 53\n");
  });
  test("rounds exact ties to even", () => {
    expect(report("2026-01-05, a, 0.25, web\n2026-01-05, b, 0.75, web\n")).toBe(
      "Week 2\n  b              0.8  Web\n  a              0.2  Web\nTotal 1.0 hours, 0 skipped\n",
    );
  });
  test("title-cases after any character without case", () => {
    expect(report("2026-01-05, a, 1, data-eng o'brien\n")).toContain("Data-Eng O'Brien");
  });
  test("skips indented comments and empty hours", () => {
    expect(report("  # a, b, c, d\n2026-01-05, a, , web\n")).toBe("Total 0.0 hours, 1 skipped\n");
  });
  test("skips a date behind a byte order mark", () => {
    expect(report("﻿2026-01-05, a, 1, web\n")).toBe("Total 0.0 hours, 1 skipped\n");
  });
});
