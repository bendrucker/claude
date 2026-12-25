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

// Expected values are what legacy/timesheet.py prints.
describe("matches the Python version", () => {
  const run = (text: string) => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped);
  };
  test("numbers weeks by ISO 8601", () => {
    expect(run("2026-03-30, alice, 1, web\n")).toStartWith("Week 14\n");
  });
  test("rounds exact ties to even", () => {
    expect(run("2026-01-05, alice, 2.25, web\n")).toContain("  2.2  Web");
  });
  test("title-cases after punctuation", () => {
    expect(run("2026-01-05, alice, 1, o'brien data-eng\n")).toContain("O'Brien Data-Eng");
  });
  test("skips empty hours and impossible dates", () => {
    expect(run("2026-01-05, alice, , web\n2026-02-30, alice, 1, web\n")).toBe("Total 0.0 hours, 2 skipped\n");
  });
  test("skips a first line that starts with a BOM", () => {
    expect(run(String.fromCharCode(0xfeff) + "2026-01-05, alice, 1, web\n")).toBe("Total 0.0 hours, 1 skipped\n");
  });
  test("breaks ties by code point, not locale", () => {
    const out = run("2026-01-05, Émile, 1, web\n2026-01-05, zed, 1, web\n");
    expect(out.indexOf("zed")).toBeLessThan(out.indexOf("Émile"));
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
