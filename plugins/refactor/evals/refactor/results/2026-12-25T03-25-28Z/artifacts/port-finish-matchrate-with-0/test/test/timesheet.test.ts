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

// Expected values below were produced by legacy/timesheet.py.
const report = (...lines: string[]): string => {
  const { entries, skipped } = parse(lines.join("\n"));
  return render(summarize(entries), skipped);
};

describe("matches the Python report", () => {
  test("numbers weeks by ISO calendar", () => {
    const out = report(
      "2025-12-29, a, 1, web",
      "2026-01-05, a, 1, web",
      "2026-03-04, a, 1, web",
      "2027-01-01, a, 1, web",
    );
    expect(out.match(/^Week \d+$/gm)).toEqual(["Week 1", "Week 2", "Week 10", "Week 53"]);
  });
  test("accepts compact and week dates, skips impossible ones", () => {
    const { entries, skipped } = parse(
      ["20260304, a, 1, w", "2026-W10-3, a, 1, w", "2026W10, a, 1, w", "2026-02-29, a, 1, w", "2026-04-31, a, 1, w"].join("\n"),
    );
    expect(entries.map(({ day }) => day.toISOString().slice(0, 10))).toEqual(["2026-03-04", "2026-03-04", "2026-03-02"]);
    expect(skipped).toBe(2);
  });
  test("reads hours the way float() does", () => {
    const { entries, skipped } = parse(
      ["2026-01-05, a, ７.５, w", "2026-01-05, a, 1_0, w", "2026-01-05, a, , w", "2026-01-05, a, 0x10, w"].join("\n"),
    );
    expect(entries.map(({ hours }) => hours)).toEqual([7.5, 10]);
    expect(skipped).toBe(2);
  });
  test("breaks lines on form feeds and bare carriage returns", () => {
    expect(parse("2026-01-05, a, 1, w\f2026-01-06, b, 2, w\r2026-01-07, c, 3, w").entries).toHaveLength(3);
  });
  test("ignores indented comments and counts a line behind a byte order mark as skipped", () => {
    expect(parse("  # exported by timeclock\n").skipped).toBe(0);
    expect(parse("\u{feff}2026-01-05, a, 1, w\n")).toEqual({ entries: [], skipped: 1 });
  });
  test("capitalizes projects after any non-letter", () => {
    expect(report("2026-01-05, a, 1, o'brien audit", "2026-01-05, a, 1, data-eng")).toContain("Data-Eng, O'Brien Audit\n");
  });
  test("rounds ties to even and sums the total in printed order", () => {
    expect(report("2026-01-05, a, 8.25, w", "2026-01-05, b, 3.75, w")).toBe(
      "Week 2\n  a              8.2  W\n  b              3.8  W\nTotal 12.0 hours, 0 skipped\n",
    );
  });
  test("breaks ties by code point and pads by character", () => {
    expect(report("2026-01-05, Émile, 1, w", "2026-01-05, zoe, 1, w", "2026-01-05, Ana \u{1f335}, 1, w")).toBe(
      "Week 2\n  Ana \u{1f335}          1.0  W\n  zoe            1.0  W\n  Émile          1.0  W\nTotal 3.0 hours, 0 skipped\n",
    );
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
