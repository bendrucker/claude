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

// Expected values come from the Python version this was ported from.
describe("parity with the Python version", () => {
  const run = (input: string): string => {
    const { entries, skipped } = parse(input);
    return render(summarize(entries), skipped);
  };
  test("rounds ties to even, title-cases after punctuation, skips empty hours and indented comments", () => {
    expect(run("2026-03-30, heidi, 0.25, data-eng\n  # note, a, 1, b\n2026-03-30, ivan, , web\n")).toBe(
      "Week 14\n  heidi          0.2  Data-Eng\nTotal 0.2 hours, 1 skipped\n",
    );
  });
  test("uses ISO weeks, breaks lines on a bare CR, and skips a line that starts with a byte order mark", () => {
    expect(run("\u{feff}2026-01-07, bob, 2.5, infra\n2027-01-01, al, 1, web\r2026-12-28, al, 1, web\n")).toBe(
      "Week 53\n  al             2.0  Web\nTotal 2.0 hours, 1 skipped\n",
    );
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
