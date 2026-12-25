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

// Behavior carried over from the Python script; expected values come from running it.
describe("matches the Python version", () => {
  const report = (text: string) => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped);
  };
  const lines = (...rows: string[]) => rows.join("\n") + "\n";

  test("numbers weeks by ISO 8601", () => {
    expect(report("2025-12-29, a, 1, web\n2027-01-01, a, 1, web\n")).toStartWith("Week 1\n");
    expect(report("2027-01-01, a, 1, web\n")).toStartWith("Week 53\n");
  });
  test("skips a line that starts with a byte order mark", () => {
    expect(report(`${String.fromCharCode(0xfeff)}2026-01-05, a, 1, web\n`)).toBe("Total 0.0 hours, 1 skipped\n");
  });
  test("skips impossible dates and empty or prefixed hours", () => {
    const rows = lines("2026-02-30,a,1,web", "2026-01,a,1,web", "2026-01-05,a,,web", "2026-01-05,a,0x10,web");
    expect(report(rows)).toBe("Total 0.0 hours, 4 skipped\n");
  });
  test("reads the other date and number forms", () => {
    const rows = lines("20260105,a,1_0,web", "2026-W02-1,a,７.５,web", "20260105xx,a,1,web");
    expect(report(rows)).toContain("Week 2\n  a             18.5  Web\n");
  });
  test("rounds exact ties to even", () => {
    expect(report("2026-01-05,a,0.25,web\n")).toContain("  0.2  Web");
    expect(report("2026-01-05,a,8.75,web\n")).toContain("  8.8  Web");
  });
  test("title-cases after any uncased character", () => {
    expect(report("2026-01-05,a,1,o'brien data-eng ß ΟΔΟΣ\n")).toContain("O'Brien Data-Eng Ss Οδος");
  });
  test("orders names and projects by code point", () => {
    const rows = lines("2026-01-05,Émile,1,🚀", "2026-01-05,Émile,1,ＱＡ", "2026-01-05,zoe,2,web");
    expect(report(rows)).toContain("  zoe            2.0  Web\n  Émile          2.0  Ｑａ, 🚀\n");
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
