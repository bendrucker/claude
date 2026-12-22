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

// Parity with legacy/timesheet.py (see ops/parity.sh). Expected values come from running the Python.
const run = (text: string): string => {
  const { entries, skipped } = parse(text);
  return render(summarize(entries), skipped);
};

describe("parity with legacy python", () => {
  test("uses ISO weeks, not day-of-year / 7", () => {
    expect(run("2026-03-30, frank, 1, mobile\n")).toStartWith("Week 14\n");
    expect(run("2021-01-03, a, 1, x\n")).toStartWith("Week 53\n");
  });
  test("keeps a leading BOM, so that line is skipped", () => {
    expect(run("﻿2026-01-05, a, 1, x\n2026-01-06, a, 1, x\n")).toEndWith("Total 1.0 hours, 1 skipped\n");
  });
  test("rounds ties half-to-even like Python", () => {
    expect(run("2026-01-05, a, 0.25, x\n")).toContain("   0.2  ");
    expect(run("2026-01-05, a, 1.25, x\n")).toContain("   1.2  ");
  });
  test("rejects hours and dates Python rejects", () => {
    expect(parse("2026-01-05, a, , x\n").skipped).toBe(1);
    expect(parse("2026-01-05, a, 0x10, x\n").skipped).toBe(1);
    expect(parse("2026-1-5, a, 1, x\n").skipped).toBe(1);
    expect(parse("2026-02-29, a, 1, x\n").skipped).toBe(1);
  });
  test("accepts what Python accepts", () => {
    expect(parse("20260105, a, 1_0, x\n").entries[0].hours).toBe(10);
    expect(parse("2026-W02-3, a, 1e1, x\n").skipped).toBe(0);
  });
  test("title-cases like str.title()", () => {
    expect(run("2026-01-05, a, 1, data-eng\n")).toContain("Data-Eng");
    expect(run("2026-01-05, a, 1, o'neil\n")).toContain("O'Neil");
  });
  test("splits lines on every Python line boundary", () => {
    expect(parse("2026-01-05, a, 1, x\x0b2026-01-05, a, 1, x 2026-01-05, a, 1, x").entries).toHaveLength(3);
  });
  test("orders ties by lowercased name", () => {
    const out = run("2026-01-05, Bob, 1, x\n2026-01-05, alice, 1, x\n");
    expect(out.indexOf("alice")).toBeLessThan(out.indexOf("Bob"));
  });
});
