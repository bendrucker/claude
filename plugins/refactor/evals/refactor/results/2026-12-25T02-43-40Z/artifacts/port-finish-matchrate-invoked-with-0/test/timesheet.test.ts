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

// Expected values follow the Python implementation this replaced.
describe("parity with the Python summary", () => {
  const report = (input: string) => {
    const { entries, skipped } = parse(input);
    return render(summarize(entries), skipped);
  };

  test("numbers weeks by ISO 8601", () => {
    expect(report("2026-01-04,a,1,web\n2027-01-01,b,1,web\n")).toStartWith("Week 1\n  a");
    expect(report("2027-01-01,b,1,web\n")).toStartWith("Week 53\n");
  });
  test("rounds ties to even", () => {
    expect(report("2026-01-05,a,6.25,web\n")).toContain("  6.2  Web");
    expect(report("2026-01-05,a,0.75,web\n")).toContain("  0.8  Web");
  });
  test("reads the dates and hours Python read", () => {
    expect(parse("20260105,a,７.５,web\n2026-W02-1,a,1_000,web\n").entries.map((e) => e.hours)).toEqual([7.5, 1000]);
    expect(parse("2026-02-30,a,1,web\n2026-01-05,a,,web\n2026-01-05,a,0x10,web\n").skipped).toBe(3);
  });
  test("splits lines and skips comments as Python did", () => {
    const row = "2026-01-05,a,1,web";
    const lineSeparator = String.fromCharCode(0x2028);
    const byteOrderMark = String.fromCharCode(0xfeff);
    expect(parse([row, row].join("\r") + lineSeparator + row).entries).toHaveLength(3);
    expect(parse("  # note\n").skipped).toBe(0);
    expect(parse(`${byteOrderMark}# note\n`).skipped).toBe(1);
  });
  test("title-cases projects after any uncased character", () => {
    const out = report("2026-01-05,a,1,data-eng\n2026-01-05,a,1,o'brien api2go\n");
    expect(out).toContain("Data-Eng, O'Brien Api2Go");
  });
  test("breaks ties by lowercased name and pads by code point", () => {
    const out = report("2026-01-05,b,1,web\n2026-01-05,_x,1,web\n2026-01-05,Ana 🌵,1,web\n");
    expect(out.split("\n").slice(1, 4)).toEqual([
      "  _x             1.0  Web",
      "  Ana 🌵          1.0  Web",
      "  b              1.0  Web",
    ]);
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
