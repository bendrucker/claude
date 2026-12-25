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

// Behavior carried over from the Python version of this script.
describe("compatibility", () => {
  const summary = (...lines: string[]) => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped);
  };
  test("numbers weeks by ISO 8601", () => {
    expect(summary("2025-12-29, a, 1, x", "2026-01-05, a, 1, x", "2027-01-01, a, 1, x")).toMatch(
      /^Week 1\n.*\nWeek 2\n.*\nWeek 53\n/,
    );
  });
  test("rounds ties to even", () => {
    expect(summary("2026-01-05, a, 2.25, x", "2026-01-05, b, 0.75, x")).toContain("  2.2  X\n");
    expect(summary("2026-01-05, b, 0.75, x")).toContain("  0.8  X\n");
  });
  test("skips empty hours and impossible dates", () => {
    expect(summary("2026-01-05, a, , x", "2026-02-30, a, 1, x")).toBe("Total 0.0 hours, 2 skipped\n");
  });
  test("ignores indented comments", () => {
    expect(summary("  # a, b, c, d")).toBe("Total 0.0 hours, 0 skipped\n");
  });
  test("title-cases after punctuation", () => {
    expect(summary("2026-01-05, a, 1, r&d", "2026-01-05, a, 1, data-eng")).toContain("Data-Eng, R&D");
  });
  test("breaks ties on hours by code point, not locale", () => {
    const out = summary("2026-01-05, Łukasz, 1, x", "2026-01-05, zoe, 1, x");
    expect(out.indexOf("zoe")).toBeLessThan(out.indexOf("Łukasz"));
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
