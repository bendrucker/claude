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

// Each expectation is what legacy/timesheet.py does with the same input.
describe("parity with the Python version", () => {
  const report = (...lines: string[]): string => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped);
  };
  test("numbers weeks by ISO 8601", () => {
    expect(report("2027-01-01,al,1,web")).toStartWith("Week 53\n");
    expect(report("2025-12-29,al,1,web")).toStartWith("Week 1\n");
  });
  test("title-cases after any non-letter", () => {
    expect(report("2026-01-05,al,1,web-app v2x o'neil")).toContain("Web-App V2X O'Neil");
  });
  test("rounds an exact tie to even", () => {
    expect(report("2026-01-05,al,2.25,web")).toContain("  2.2  Web");
    expect(report("2026-01-05,al,2.75,web")).toContain("  2.8  Web");
  });
  test("skips empty and hexadecimal hours", () => {
    expect(parse("2026-01-05,al,,web\n2026-01-05,al,0x10,web").skipped).toBe(2);
  });
  test("skips a day the month does not have", () => {
    expect(parse("2026-02-30,al,1,web").skipped).toBe(1);
  });
  test("ignores indented comments", () => {
    expect(parse("  # exported by timeclock").skipped).toBe(0);
  });
  test("breaks lines on a bare carriage return", () => {
    expect(parse("2026-01-05,al,1,web\r2026-01-05,bo,1,web").entries).toHaveLength(2);
  });
  test("skips a first line that starts with a byte order mark", () => {
    expect(parse(`${String.fromCharCode(0xfeff)}2026-01-05,al,1,web`).skipped).toBe(1);
  });
  test("breaks ties on hours by code point", () => {
    const out = report("2026-01-05,bo,1,web", "2026-01-05,_al,1,web", "2026-01-05,Łu,1,web", "2026-01-05,zed,1,web");
    expect(out.split("\n").slice(1, 5).map((line) => line.trim().split(" ")[0])).toEqual(["_al", "bo", "zed", "Łu"]);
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
