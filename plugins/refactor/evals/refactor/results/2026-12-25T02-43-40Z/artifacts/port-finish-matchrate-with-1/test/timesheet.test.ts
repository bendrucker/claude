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

// Expected values are what legacy/timesheet.py printed for the same input.
describe("matches the Python summary", () => {
  const report = (...lines: string[]) => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped);
  };

  test("numbers weeks by ISO 8601, across a year boundary", () => {
    const out = report("2025-12-29, a, 1, w", "2026-01-05, a, 1, w", "2027-01-01, a, 1, w");
    expect(out.match(/^Week \d+$/gm)).toEqual(["Week 1", "Week 2", "Week 53"]);
  });
  test("rounds exact ties to even", () => {
    const out = report("2026-01-05, a, 2.25, w", "2026-01-05, b, 0.75, w");
    expect(out).toBe("Week 2\n  a              2.2  W\n  b              0.8  W\nTotal 3.0 hours, 0 skipped\n");
  });
  test("starts a new word after punctuation and digits", () => {
    const out = report("2026-01-05, a, 1, o'brien data-eng v2api");
    expect(out).toContain("O'Brien Data-Eng V2Api");
  });
  test("skips empty and non-decimal hours", () => {
    expect(parse("2026-01-05, a, , w\n2026-01-05, a, 0x10, w\n").skipped).toBe(2);
  });
  test("skips dates that do not exist", () => {
    expect(parse("2026-02-30, a, 1, w\n2026-01, a, 1, w\n").skipped).toBe(2);
  });
  test("ignores indented comments", () => {
    expect(parse("  # exported by timeclock\n")).toEqual({ entries: [], skipped: 0 });
  });
  test("skips a line that starts with a byte order mark", () => {
    expect(parse("﻿2026-01-05, a, 1, w\n").skipped).toBe(1);
  });
  test("breaks ties by lowercased name in code point order", () => {
    const out = report("2026-01-05, ab, 1, w", "2026-01-05, Émile, 1, w", "2026-01-05, a_b, 1, w", "2026-01-05, Zed, 1, w");
    expect([...out.matchAll(/^ {2}(\S+)/gm)].map((m) => m[1])).toEqual(["a_b", "ab", "Zed", "Émile"]);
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
