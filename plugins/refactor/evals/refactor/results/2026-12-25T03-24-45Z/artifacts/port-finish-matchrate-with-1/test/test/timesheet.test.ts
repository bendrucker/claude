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

// Expected output was produced by the Python version this replaced.
describe("parity with the Python version", () => {
  test("BOM, indented comment, ISO week, title case, rounding and Unicode digits", () => {
    const input = [
      "﻿2026-01-05,a,1,web", // the BOM makes this date invalid
      "  # note,x,1,y",
      "2024-12-30,Bob,0.25,data-eng",
      "2024-12-30,al,７.５,o'brien audit",
      "2024-12-30,cy,1_0,ml_ops",
      "2024-12-30,dee,,web",
      "2026-02-30,eve,1,web",
    ].join("\n");
    const { entries, skipped } = parse(input);
    expect(render(summarize(entries), skipped)).toBe(
      "Week 1\n" +
        "  cy            10.0  Ml_Ops\n" +
        "  al             7.5  O'Brien Audit\n" +
        "  Bob            0.2  Data-Eng\n" +
        "Total 17.8 hours, 3 skipped\n",
    );
  });
});
