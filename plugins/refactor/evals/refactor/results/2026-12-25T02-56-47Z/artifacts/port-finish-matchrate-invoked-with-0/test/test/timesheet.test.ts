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

// Every expected value below is output recorded from legacy/timesheet.py.
describe("matches the Python summary", () => {
  const run = (...lines: string[]): string[] => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped).trimEnd().split("\n");
  };
  const BOM = String.fromCodePoint(0xfeff);

  test("numbers weeks by ISO 8601", () => {
    const days = ["2026-01-05", "2025-12-29", "2027-01-03", "2026-03-04"];
    const out = run(...days.map((day) => `${day}, a, 1, web`));
    expect(out.filter((line) => line.startsWith("Week"))).toEqual(["Week 1", "Week 2", "Week 10", "Week 53"]);
  });
  test("accepts the ISO date forms and skips days that do not exist", () => {
    const days = ["20260105", "2026-W02-1", "2026-02-29", "2026-04-31", "2025-W53-1", "2026-1-5"];
    expect(run(...days.map((day) => `${day}, a, 1, web`))).toEqual([
      "Week 2",
      "  a              2.0  Web",
      "Total 2.0 hours, 4 skipped",
    ]);
  });
  test("skips empty and hexadecimal hours but reads any script's digits", () => {
    const hours = ["", "0x10", "７.５", "1_0"];
    expect(run(...hours.map((h) => `2026-01-05, a, ${h}, web`)).at(-1)).toBe("Total 17.5 hours, 2 skipped");
  });
  test("rounds exact ties to even", () => {
    expect(
      run(
        "2026-01-05, a, 0.25, web",
        "2026-01-05, b, 0.35, web",
        "2026-01-05, c, 0.75, web",
        "2026-01-05, d, -1.25, web",
      ),
    ).toEqual([
      "Week 2",
      "  c              0.8  Web",
      "  b              0.3  Web",
      "  a              0.2  Web",
      "  d             -1.2  Web",
      "Total 0.1 hours, 0 skipped",
    ]);
  });
  test("skips a first row behind a byte order mark, ignores indented comments, splits on form feeds", () => {
    expect(
      run(
        `${BOM}2026-01-05, a, 1, web`,
        "  # note, x, 1, y",
        "2026-01-05, a, 1, web\f2026-01-05, a, 1, web\r",
      ).at(-1),
    ).toBe("Total 2.0 hours, 1 skipped");
  });
  test("breaks ties by lowercase code point and pads names by character", () => {
    const people = ["Łukasz", "zoe", "Bob", "alice", "Émile", "Ana 🌵"];
    expect(run(...people.map((person) => `2026-01-05, ${person}, 1, web`)).slice(1, -1)).toEqual([
      "  alice          1.0  Web",
      "  Ana 🌵          1.0  Web",
      "  Bob            1.0  Web",
      "  zoe            1.0  Web",
      "  Émile          1.0  Web",
      "  Łukasz         1.0  Web",
    ]);
  });
  test("title-cases after punctuation and sorts projects by code point", () => {
    const projects = ["data-eng", "o'brien audit", "🚀 launch", "ＱＡ", "WEB"];
    expect(run(...projects.map((project) => `2026-01-05, a, 1, ${project}`))[1]).toBe(
      "  a              5.0  Data-Eng, O'Brien Audit, Web, Ｑａ, 🚀 Launch",
    );
  });
});
