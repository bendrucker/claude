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

// Expected values were recorded from legacy/timesheet.py, which this replaced.
describe("parity with the Python version", () => {
  const report = (...lines: string[]) => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped);
  };

  test("prints the same report", () => {
    expect(
      report(
        "2026-12-31, bob, 8.25, o'brien audit",
        "2027-01-01, Bob, 2, ml-ops",
        "2026-12-30, Ana 🌵, ７.５, 🚀 launch",
        "2026-12-30, Ana 🌵, 1_0, ＱＡ",
        "2026-02-29, al, 1, x",
        "2026-01-05, al, , x",
        "  # c",
      ),
    ).toBe(
      [
        "Week 53",
        "  Ana 🌵         17.5  Ｑａ, 🚀 Launch",
        "  bob            8.2  O'Brien Audit",
        "  Bob            2.0  Ml-Ops",
        "Total 27.8 hours, 2 skipped",
        "",
      ].join("\n"),
    );
  });

  test.each([
    ["2026-01-04", 1],
    ["2026-01-05", 2],
    ["2024-12-30", 1],
    ["2021-01-03", 53],
    ["20260105", 2],
    ["2026-W53-1", 53],
    ["2026W01", 1],
  ])("puts %s in ISO week %i", (day, week) => {
    expect([...summarize(parse(`${day},al,1,x`).entries).keys()]).toEqual([week]);
  });

  test.each(["2026-02-29", "2026-04-31", "2026-1-5", "2025-W53-1", "0000-01-01"])("skips the date %s", (day) => {
    expect(parse(`${day},al,1,x`)).toEqual({ entries: [], skipped: 1 });
  });

  test.each(["", "0x10", "1__0", "1 0"])("skips the hours %p", (hours) => {
    expect(parse(`2026-01-05,al,${hours},x`)).toEqual({ entries: [], skipped: 1 });
  });

  test("skips a first line that starts with a byte order mark", () => {
    const mark = String.fromCodePoint(0xfeff);
    expect(parse(`${mark}2026-01-05,al,1,x\n2026-01-05,al,2,x`)).toMatchObject({ entries: [{ hours: 2 }], skipped: 1 });
  });

  test("splits on every line break Python does", () => {
    expect(parse(["\r", "\v", "\x1c", "\x85", String.fromCodePoint(0x2028), ""].map((end) => `2026-01-05,al,1,x${end}`).join("")).entries).toHaveLength(6);
  });

  test("breaks ties on hours by lowercase name", () => {
    const out = report("2026-01-05,Émile,1,x", "2026-01-05,zoe,1,x", "2026-01-05,Bob,1,x", "2026-01-05,alice,1,x");
    expect(out.match(/alice|Bob|zoe|Émile/g)).toEqual(["alice", "Bob", "zoe", "Émile"]);
  });
});
