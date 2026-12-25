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

const report = (input: string): string => {
  const { entries, skipped } = parse(input);
  return render(summarize(entries), skipped);
};

// Expected values are the output of the Python script this replaced.
describe("matches the Python version", () => {
  test("uses ISO week numbers", () => {
    expect(report("2025-12-29,a,1,web\n")).toStartWith("Week 1\n");
    expect(report("2021-01-03,a,1,web\n")).toStartWith("Week 53\n");
  });
  test("rounds exact halves to even", () => {
    expect(report("2026-01-05,a,2.25,web\n")).toContain("  2.2  ");
    expect(report("2026-01-05,a,2.75,web\n")).toContain("  2.8  ");
  });
  test("skips empty hours and indented comments", () => {
    expect(report("  # note\n2026-01-05,a,,web\n")).toBe("Total 0.0 hours, 1 skipped\n");
  });
  test("skips a line that starts with a byte order mark", () => {
    expect(report("﻿2026-01-05,a,1,web\n")).toBe("Total 0.0 hours, 1 skipped\n");
  });
  test("rejects a day that does not exist", () => {
    expect(report("2026-02-30,a,1,web\n")).toBe("Total 0.0 hours, 1 skipped\n");
  });
  test("title-cases after punctuation", () => {
    expect(report("2026-01-05,a,1,o'brien data-eng\n")).toContain("O'Brien Data-Eng");
  });
  test("orders names by code point", () => {
    const out = report("2026-01-05,Łukasz,1,web\n2026-01-05,zoe,1,web\n");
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
