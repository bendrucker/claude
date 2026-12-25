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

// Expected values are what legacy/timesheet.py prints for the same input.
describe("matches the Python version", () => {
  const run = (...lines: string[]): string => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped);
  };
  test("numbers weeks by ISO 8601", () => {
    expect(run("2026-01-01,a,1,web", "2027-01-01,a,1,web")).toStartWith("Week 1\n");
    expect(run("2027-01-01,a,1,web")).toStartWith("Week 53\n");
  });
  test("skips empty hours and impossible dates", () => {
    expect(run("2026-01-05,a,,web", "2026-02-29,a,1,web")).toBe("Total 0.0 hours, 2 skipped\n");
  });
  test("skips indented comments", () => {
    expect(run("  # a, b, c, d")).toBe("Total 0.0 hours, 0 skipped\n");
  });
  test("skips a first line that starts with a byte order mark", () => {
    expect(run("﻿2026-01-05,a,1,web")).toBe("Total 0.0 hours, 1 skipped\n");
  });
  test("title-cases after any uncased character", () => {
    expect(run("2026-01-05,a,1,o'brien data-eng")).toContain("O'Brien Data-Eng");
  });
  test("rounds ties to even", () => {
    expect(run("2026-01-05,a,0.25,web")).toEndWith("Total 0.2 hours, 0 skipped\n");
  });
  test("orders ties by lower-cased code point and pads by code point", () => {
    expect(run("2026-01-05,Émile,1,web", "2026-01-05,zed 🌵,1,web")).toContain(
      "  zed 🌵          1.0  Web\n  Émile          1.0  Web\n",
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
