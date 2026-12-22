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

// Parity with legacy/timesheet.py, each case a divergence the first port had.
describe("matches the Python report", () => {
  const report = (text: string): string => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped);
  };
  test("uses ISO week numbers", () => {
    expect(report("2026-03-30, a, 1, w\n")).toStartWith("Week 14\n");
    expect(report("2027-01-01, a, 1, w\n")).toStartWith("Week 53\n");
  });
  test("accepts every date form date.fromisoformat does", () => {
    expect(parse("20260105, a, 1, w\n2026-W02-1, a, 1, w\n2026-W02, a, 1, w\n").skipped).toBe(0);
    expect(parse("2026-02-29, a, 1, w\n2026-1-5, a, 1, w\n").skipped).toBe(2);
  });
  test("parses hours like float()", () => {
    expect(parse("2026-01-05, a, 1_0, w\n").entries[0].hours).toBe(10);
    expect(parse("2026-01-05, a, , w\n2026-01-05, a, 0x10, w\n").skipped).toBe(2);
  });
  test("skips indented comments", () => {
    expect(parse("   # note, with, four, commas\n").skipped).toBe(0);
  });
  test("title-cases projects like str.title()", () => {
    expect(report("2026-01-05, a, 1, web-app\n")).toContain("Web-App");
  });
  test("rounds halves to even", () => {
    expect(report("2026-01-05, a, 0.25, w\n")).toContain("  0.2  W");
  });
  test("breaks hour ties by lowercase code point", () => {
    const out = report("2026-01-05, émile, 1, w\n2026-01-05, Zed, 1, w\n");
    expect(out.indexOf("Zed")).toBeLessThan(out.indexOf("émile"));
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
