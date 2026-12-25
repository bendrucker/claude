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

// Every expected value here is the output of the original legacy/timesheet.py.
describe("matches the Python version", () => {
  const byteOrderMark = String.fromCharCode(0xfeff);
  const lineSeparator = String.fromCharCode(0x2028);
  const run = (...lines: string[]): string => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped);
  };

  test("numbers weeks by ISO 8601", () => {
    expect(run("2026-01-05, a, 1, x", "2026-01-04, a, 1, x", "2024-12-30, a, 1, x", "2021-01-01, a, 1, x")).toBe(
      "Week 1\n  a              2.0  X\nWeek 2\n  a              1.0  X\nWeek 53\n  a              1.0  X\nTotal 4.0 hours, 0 skipped\n",
    );
  });
  test("breaks lines at form feeds, carriage returns, and Unicode separators", () => {
    expect(run(`2026-01-05, a, 1, x\f2026-01-05, b, 1, x\r2026-01-05, c, 1, x${lineSeparator}tail`, "  # c")).toBe(
      "Week 2\n  a              1.0  X\n  b              1.0  X\n  c              1.0  X\nTotal 3.0 hours, 1 skipped\n",
    );
  });
  test("skips a first row that starts with a byte order mark", () => {
    expect(run(`${byteOrderMark}2026-01-05, a, 1, x`, "2026-01-05, b, 2, x")).toBe(
      "Week 2\n  b              2.0  X\nTotal 2.0 hours, 1 skipped\n",
    );
  });
  test("accepts the hours and dates that Python does", () => {
    expect(
      run(
        "2026-01-05, a, , x",
        "2026-01-05, a, 0x10, x",
        "2026-02-30, a, 1, x",
        "2026-01-05, a, 1_0, x",
        "20260105, a, ７.５, x",
      ),
    ).toBe("Week 2\n  a             17.5  X\nTotal 17.5 hours, 3 skipped\n");
  });
  test("title-cases after any punctuation and sorts projects by code point", () => {
    expect(run("2026-01-05, a, 1, o'brien data-eng", "2026-01-05, a, 1, ＷＥＢ", "2026-01-05, a, 1, 🚀 launch")).toBe(
      "Week 2\n  a              3.0  O'Brien Data-Eng, Ｗｅｂ, 🚀 Launch\nTotal 3.0 hours, 0 skipped\n",
    );
  });
  test("rounds ties to even", () => {
    expect(run("2026-01-05, a, 8.25, x", "2026-01-05, b, 0.75, x")).toBe(
      "Week 2\n  a              8.2  X\n  b              0.8  X\nTotal 9.0 hours, 0 skipped\n",
    );
  });
  test("orders and pads names by code point, ignoring case", () => {
    expect(
      run(...["bob", "Émile", "zoe", "Bob", "_x", "Ana 🌵"].map((person) => `2026-01-05, ${person}, 1, x`)),
    ).toBe(
      "Week 2\n  _x             1.0  X\n  Ana 🌵          1.0  X\n  bob            1.0  X\n  Bob            1.0  X\n  zoe            1.0  X\n  Émile          1.0  X\nTotal 6.0 hours, 0 skipped\n",
    );
  });
  test("adds the total in printed order", () => {
    // Adding these in input order gives 0.5 instead.
    expect(run("2026-01-05, c, 0.1, x", "2026-01-05, b, 0.15, x", "2026-01-05, a, 0.2, x")).toBe(
      "Week 2\n  a              0.2  X\n  b              0.1  X\n  c              0.1  X\nTotal 0.4 hours, 0 skipped\n",
    );
  });
});
