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

describe("same behavior as the Python version", () => {
  const report = (input: string) => {
    const { entries, skipped } = parse(input);
    return render(summarize(entries), skipped);
  };
  test("numbers weeks by ISO 8601", () => {
    expect(report("2027-01-01, alice, 1, web\n")).toStartWith("Week 53\n");
    expect(report("2025-12-29, alice, 1, web\n")).toStartWith("Week 1\n");
  });
  test("skips dates that do not exist and empty hours", () => {
    expect(parse("2026-02-30, a, 1, web\n2026-01-05, a, , web\n").skipped).toBe(2);
  });
  test("skips indented comments", () => {
    expect(parse("  # exported by timeclock\n").skipped).toBe(0);
  });
  test("treats a byte order mark as data", () => {
    const bom = String.fromCharCode(0xfeff);
    expect(parse(`${bom}2026-01-05, alice, 1, web\n`).skipped).toBe(1);
  });
  test("capitalizes after punctuation", () => {
    expect(report("2026-01-05, a, 1, o'brien data-eng\n")).toContain("O'Brien Data-Eng");
  });
  test("rounds exact ties to even", () => {
    expect(report("2026-01-05, a, 0.25, web\n")).toContain("Total 0.2 hours");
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
