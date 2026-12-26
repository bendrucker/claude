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

// Expected values are the output of the Python version for the same input.
describe("matches the Python version", () => {
  const report = (...lines: string[]) => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped);
  };

  test("numbers weeks by ISO 8601 across year boundaries", () => {
    expect(report("2025-12-29, a, 1, web", "2026-01-05, b, 1, web", "2027-01-01, c, 1, web")).toBe(
      [
        "Week 1",
        "  a              1.0  Web",
        "Week 2",
        "  b              1.0  Web",
        "Week 53",
        "  c              1.0  Web",
        "Total 3.0 hours, 0 skipped",
        "",
      ].join("\n"),
    );
  });

  test("rounds ties to even, orders and pads names, and title-cases projects", () => {
    expect(
      report(
        "2026-01-05, zoe, 2.25, data-eng",
        "2026-01-05, Émile, 2.25, o'brien audit",
        "2026-01-05, Bob, 2.25, web",
        "2026-01-05, Ana 🌵, 0.75, 🚀 launch",
        "2026-01-05, Ana 🌵, 0, ＱＡ",
        "  # note",
        "2026-01-05, bob, , web",
        "2026-02-30, bob, 1, web",
      ),
    ).toBe(
      [
        "Week 2",
        "  Bob            2.2  Web",
        "  zoe            2.2  Data-Eng",
        "  Émile          2.2  O'Brien Audit",
        "  Ana 🌵          0.8  Ｑａ, 🚀 Launch",
        "Total 7.5 hours, 2 skipped",
        "",
      ].join("\n"),
    );
  });

  test("counts a first line behind a byte order mark as skipped", () => {
    expect(report("﻿# exported by timeclock", "2026-01-05, a, 1, web")).toEndWith("Total 1.0 hours, 1 skipped\n");
  });
});
