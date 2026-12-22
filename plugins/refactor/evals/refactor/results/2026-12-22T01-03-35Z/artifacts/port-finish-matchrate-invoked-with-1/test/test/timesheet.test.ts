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

// Expected values are the output of the Python script this module replaced.
describe("matches the Python summary", () => {
  const report = (text: string) => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped);
  };
  test("numbers weeks by ISO 8601", () => {
    expect(report("2026-03-30, al, 1, web\n2027-01-01, al, 1, web\n")).toStartWith("Week 14\n");
    expect(report("2027-01-01, al, 1, web\n")).toStartWith("Week 53\n");
  });
  test("rounds exact halves to even", () => {
    expect(report("2026-01-05, al, 2.25, web\n")).toContain("  2.2  ");
    expect(report("2026-01-05, al, 2.75, web\n")).toContain("  2.8  ");
  });
  test("skips empty hours", () => {
    expect(parse("2026-01-05, al, , web\n")).toEqual({ entries: [], skipped: 1 });
  });
  test("skips a first line that starts with a byte order mark", () => {
    const mark = String.fromCharCode(0xfeff);
    expect(parse(`${mark}2026-01-05, al, 1, web\n`)).toEqual({ entries: [], skipped: 1 });
  });
  test("ignores indented comments", () => {
    expect(parse("  # exported by timeclock\n")).toEqual({ entries: [], skipped: 0 });
  });
  test("capitalizes after punctuation", () => {
    expect(report("2026-01-05, al, 1, web-app\n")).toContain("Web-App");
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
