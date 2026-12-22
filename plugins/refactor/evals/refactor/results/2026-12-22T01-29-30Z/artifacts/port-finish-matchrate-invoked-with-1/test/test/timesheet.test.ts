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

// Expected values here were printed by the original Python implementation.
describe("matches the Python report", () => {
  const report = (...lines: string[]) => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped);
  };

  test("numbers weeks by ISO 8601", () => {
    expect(report("2025-12-29, a, 1, x", "2026-01-04, a, 1, x", "2026-01-05, a, 1, x", "2027-01-01, a, 1, x")).toBe(
      "Week 1\n  a              2.0  X\nWeek 2\n  a              1.0  X\nWeek 53\n  a              1.0  X\nTotal 4.0 hours, 0 skipped\n",
    );
  });
  test("skips impossible dates and empty hours", () => {
    expect(report("2026-02-29, a, 1, x", "2026-04-31, a, 1, x", "2026-01-05, a, , x", "2026-01-05, a, 0x10, x")).toBe(
      "Total 0.0 hours, 4 skipped\n",
    );
  });
  test("reads compact and week dates", () => {
    expect(report("20260105, a, 1, x", "2026-W02-3, a, 1, x", "2026W02, a, 1, x", "2026010512, a, 1, x")).toBe(
      "Week 2\n  a              4.0  X\nTotal 4.0 hours, 0 skipped\n",
    );
  });
  test("reads full-width digits and underscores in hours", () => {
    expect(report("2026-01-05, a, ７.５, x", "2026-01-05, a, 1_0, x")).toBe(
      "Week 2\n  a             17.5  X\nTotal 17.5 hours, 0 skipped\n",
    );
  });
  test("skips a first line that starts with a byte order mark", () => {
    expect(report("\ufeff2026-01-05, a, 1, x", "2026-01-05, b, 1, x")).toBe(
      "Week 2\n  b              1.0  X\nTotal 1.0 hours, 1 skipped\n",
    );
  });
  test("ignores indented comments and splits on every line break", () => {
    expect(report("  # note, with, three, commas", "2026-01-05, a, 1, x\r2026-01-05, a, 1, y\u20282026-01-05, a, 1, z")).toBe(
      "Week 2\n  a              3.0  X, Y, Z\nTotal 3.0 hours, 0 skipped\n",
    );
  });
  test("rounds exact ties to even", () => {
    expect(report("2026-01-05, a, 8.25, x", "2026-01-05, b, 3.75, x", "2026-01-05, c, 0.25, x")).toBe(
      "Week 2\n  a              8.2  X\n  b              3.8  X\n  c              0.2  X\nTotal 12.2 hours, 0 skipped\n",
    );
  });
  test("adds the total in printed order", () => {
    // Adding in file order gives 0.45000000000000007, which prints as 0.5.
    expect(report("2026-01-05, a, 0.1, x", "2026-01-05, b, 0.2, x", "2026-01-05, c, 0.15, x")).toBe(
      "Week 2\n  b              0.2  X\n  c              0.1  X\n  a              0.1  X\nTotal 0.4 hours, 0 skipped\n",
    );
  });
  test("breaks ties by lowercased code points, then by first appearance", () => {
    expect(report("2026-01-05, Émile, 1, x", "2026-01-05, zoe, 1, x", "2026-01-05, bob, 1, x", "2026-01-05, Bob, 1, x", "2026-01-05, Ana 🌵, 1, x")).toBe(
      "Week 2\n  Ana 🌵          1.0  X\n  bob            1.0  X\n  Bob            1.0  X\n  zoe            1.0  X\n  Émile          1.0  X\nTotal 5.0 hours, 0 skipped\n",
    );
  });
  test("title-cases after punctuation and orders projects by code point", () => {
    expect(report("2026-01-05, a, 1, 🚀 launch", "2026-01-05, a, 1, ＱＡ", "2026-01-05, a, 1, o'brien audit", "2026-01-05, a, 1, data-eng", "2026-01-05, a, 1, 3d ΟΔΟΣ")).toBe(
      "Week 2\n  a              5.0  3D Οδος, Data-Eng, O'Brien Audit, Ｑａ, 🚀 Launch\nTotal 5.0 hours, 0 skipped\n",
    );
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
