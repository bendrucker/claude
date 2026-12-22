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
  test("rejects hours Python's float() rejects", () => {
    expect(parse("2026-01-05, a, , x\n2026-01-05, a, 0x10, x\n").skipped).toBe(2);
  });
  test("skips indented comments", () => {
    expect(parse("  # note\n").entries).toHaveLength(0);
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
  test("uses ISO week numbers like date.isocalendar()", () => {
    const text = "2026-01-05, a, 1, x\n2025-12-29, b, 1, x\n2027-01-03, c, 1, x\n";
    const out = render(summarize(parse(text).entries), 0);
    expect(out.split("\n").filter((line) => line.startsWith("Week"))).toEqual(["Week 1", "Week 2", "Week 53"]);
  });
  test("rounds ties to even like Python's .1f", () => {
    const out = render(summarize(parse("2026-01-05, a, 0.25, x\n2026-01-05, b, 0.75, x\n").entries), 0);
    expect(out).toContain("b              0.8");
    expect(out).toContain("a              0.2");
  });
  test("title-cases projects like str.title()", () => {
    const weeks = summarize(parse("2026-01-05, a, 1, mobile-app\n").entries);
    expect([...[...weeks.values()][0].get("a")!.projects]).toEqual(["Mobile-App"]);
  });
  test("ends with the total", () => {
    expect(out.trimEnd().split("\n").at(-1)).toBe("Total 11.5 hours, 0 skipped");
  });
});
