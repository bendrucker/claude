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

// Each case is a divergence the differential run against legacy/timesheet.py found.
describe("parity with legacy/timesheet.py", () => {
  const run = (text: string): string => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped);
  };
  test("uses ISO week numbers, including year boundaries", () => {
    expect(run("2026-03-30, a, 1, x\n")).toStartWith("Week 14\n");
    expect(run("2025-12-29, a, 1, x\n")).toStartWith("Week 1\n");
  });
  test("skips empty hours instead of reading them as 0", () => {
    expect(parse("2026-01-05, a, , x\n").skipped).toBe(1);
  });
  test("treats indented lines starting with # as comments", () => {
    expect(parse("  # exported\n").skipped).toBe(0);
  });
  test("does not strip a BOM", () => {
    expect(parse("﻿2026-01-05, a, 1, x\n").skipped).toBe(1);
  });
  test("splits lines where str.splitlines does", () => {
    expect(parse("2026-01-05, a, 1, x\f2026-01-05, b, 1, x 2026-01-05, c, 1, x").entries).toHaveLength(3);
  });
  test("reads Unicode digits in hours", () => {
    expect(parse("2026-01-05, a, ５.５, x\n").entries[0].hours).toBe(5.5);
  });
  test("rounds exact ties to even", () => {
    const out = run("2026-01-05, a, 0.25, x\n2026-01-05, b, 0.75, x\n");
    expect(out).toContain("  b              0.8  X\n  a              0.2  X\n");
    expect(out).toContain("Total 1.0 hours");
  });
  test("title-cases projects like str.title", () => {
    expect(run("2026-01-05, a, 1, data-eng\n")).toContain("Data-Eng");
    expect(run("2026-01-05, a, 1, o'brien audit\n")).toContain("O'Brien Audit");
  });
  test("orders tied names by lowercase code point, not locale", () => {
    const out = run("2026-01-05, zoe, 1, x\n2026-01-05, Émile, 1, x\n");
    expect(out.indexOf("zoe")).toBeLessThan(out.indexOf("Émile"));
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
