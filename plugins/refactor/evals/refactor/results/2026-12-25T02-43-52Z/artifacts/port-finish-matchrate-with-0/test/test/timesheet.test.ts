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

// Expected values are what legacy/timesheet.py printed for the same input.
describe("parity with the Python version", () => {
  const run = (...lines: string[]) => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped);
  };

  test("numbers weeks by ISO 8601", () => {
    expect(run("2026-01-04,a,1,x", "2026-01-05,a,1,x", "2027-01-01,a,1,x")).toBe(
      "Week 1\n  a              1.0  X\nWeek 2\n  a              1.0  X\nWeek 53\n  a              1.0  X\nTotal 3.0 hours, 0 skipped\n",
    );
  });
  test("skips empty, hex, and impossible values", () => {
    expect(parse("2026-01-05,a,,x\n2026-01-05,a,0x10,x\n2026-02-30,a,1,x\n").skipped).toBe(3);
  });
  test("reads fullwidth digits", () => {
    expect(parse("2026-01-05,a,７.５,x\n").entries[0].hours).toBe(7.5);
  });
  test("keeps a BOM in its line, so the row is skipped", () => {
    const bom = String.fromCharCode(0xfeff);
    expect(parse(`${bom}2026-01-05,a,1,x\n`).skipped).toBe(1);
  });
  test("breaks lines on form feed and U+2028", () => {
    const separator = String.fromCharCode(0x2028);
    const { entries, skipped } = parse(`\f2026-01-05,a,1,web${separator}redesign\n`);
    expect([entries.length, entries[0].project, skipped]).toEqual([1, "web", 1]);
  });
  test("title-cases after any uncased character and sorts by code point", () => {
    expect(run("2026-01-05,a,1,o'brien data-eng", "2026-01-05,a,1,🚀 launch", "2026-01-05,a,1,ＱＡ")).toContain(
      "O'Brien Data-Eng, Ｑａ, 🚀 Launch",
    );
  });
  test("rounds exact ties to even", () => {
    expect(run("2026-01-05,a,0.25,x")).toContain("Total 0.2 hours");
  });
  test("pads names by code point", () => {
    expect(run("2026-01-05,Ana 🌵,2,x")).toContain("  Ana 🌵          2.0  X");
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
