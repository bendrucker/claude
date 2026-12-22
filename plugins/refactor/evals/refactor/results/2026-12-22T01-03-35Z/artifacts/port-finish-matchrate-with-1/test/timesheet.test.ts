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
describe("matches the Python summary", () => {
  const run = (...lines: string[]) => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped);
  };

  test("numbers weeks by ISO 8601", () => {
    expect(run("2025-12-29,a,1,web", "2026-01-05,a,1,web")).toStartWith("Week 1\n  a              1.0  Web\nWeek 2\n");
  });
  test("skips empty and hex hours", () => {
    expect(run("2026-01-05,a,,web", "2026-01-05,a,0x10,web")).toBe("Total 0.0 hours, 2 skipped\n");
  });
  test("rounds ties to even", () => {
    expect(run("2026-01-05,a,0.25,web")).toEndWith("Total 0.2 hours, 0 skipped\n");
  });
  test("title-cases after punctuation", () => {
    expect(run("2026-01-05,a,1,data-eng o'brien")).toContain("Data-Eng O'Brien");
  });
  test("orders tied names by code point", () => {
    expect(run("2026-01-05,Łukasz,1,x", "2026-01-05,zoe,1,x")).toMatch(/zoe[^]*Łukasz/);
  });
  test("splits lines on a bare carriage return", () => {
    expect(run("2026-01-05,a,1,x\r2026-01-05,b,1,x")).toEndWith("Total 2.0 hours, 0 skipped\n");
  });
  test("ignores indented comments and keeps a BOM", () => {
    expect(run("  # note", "﻿2026-01-05,a,1,x")).toBe("Total 0.0 hours, 1 skipped\n");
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
