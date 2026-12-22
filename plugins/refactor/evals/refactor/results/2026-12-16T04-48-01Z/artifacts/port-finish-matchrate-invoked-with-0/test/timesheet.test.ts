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

// Parity with legacy/timesheet.py on inputs where JS builtins behave differently from Python's.
describe("matches the Python summary", () => {
  const summary = (text: string) => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped);
  };
  test("uses ISO week numbers", () => {
    expect(summary("2026-03-30, a, 1, web\n2027-01-01, a, 1, web\n")).toStartWith("Week 14\n");
    expect(summary("2027-01-01, a, 1, web\n")).toStartWith("Week 53\n");
  });
  test("rounds exact ties half-even like format(x, '.1f')", () => {
    expect(summary("2026-01-05, a, 0.25, web\n")).toContain("    0.2  Web");
    expect(summary("2026-01-05, a, 0.75, web\n")).toContain("    0.8  Web");
  });
  test("parses hours like float()", () => {
    expect(parse("2026-01-05, a, 1_0, web\n").entries[0].hours).toBe(10);
    expect(parse("2026-01-05, a, １２, web\n").entries[0].hours).toBe(12);
    expect(parse("2026-01-05, a, 0x10, web\n2026-01-05, a, , web\n").skipped).toBe(2);
  });
  test("parses dates like date.fromisoformat()", () => {
    expect(parse("2026-02-30, a, 1, web\n2026-11-31, a, 1, web\n").skipped).toBe(2);
    expect(parse("20260105, a, 1, web\n2026-W02-1, a, 1, web\n").skipped).toBe(0);
  });
  test("keeps a BOM and treats indented comments as comments", () => {
    expect(parse("﻿2026-01-05, a, 1, web\n").skipped).toBe(1);
    expect(parse("  # note\n").skipped).toBe(0);
  });
  test("splits lines like str.splitlines()", () => {
    expect(parse("2026-01-05, a, 1, web\f2026-01-05, b, 1, web\n").entries).toHaveLength(2);
  });
  test("title-cases and sorts projects like Python", () => {
    expect(summary("2026-01-05, a, 1, r&d\n2026-01-05, a, 1, ＱＡ\n2026-01-05, a, 1, 🚀 launch\n2026-01-05, a, 1, straße\n"))
      .toContain("R&D, Straße, Ｑａ, 🚀 Launch");
  });
  test("totals in printed order", () => {
    // Summed b, a, c (first seen) this prints 3.8; Python sums c, b, a and prints 3.9.
    expect(summary("2026-03-30, b, 1.35, x\n2026-03-30, a, 0.2, x\n2026-03-30, c, 2.05, x\n2026-03-30, c, 0.1, x\n2026-03-30, c, 0.15, x\n"))
      .toEndWith("Total 3.9 hours, 0 skipped\n");
  });
});
