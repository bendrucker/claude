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

// Every expected value here was printed by legacy/timesheet.py for the same input.
describe("matches the Python version", () => {
  const report = (...lines: string[]): string[] => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped).trimEnd().split("\n");
  };

  test("numbers weeks by ISO 8601, including across a year boundary", () => {
    const out = report("2024-12-30, a, 1, x", "2026-01-04, a, 1, x", "2026-01-05, a, 1, x", "2021-01-01, a, 1, x");
    expect(out).toEqual([
      "Week 1",
      "  a              2.0  X",
      "Week 2",
      "  a              1.0  X",
      "Week 53",
      "  a              1.0  X",
      "Total 4.0 hours, 0 skipped",
    ]);
  });

  test("skips impossible dates, blank or hex hours, and a line starting with a byte order mark", () => {
    const out = report(
      "2026-02-29, a, 1, x",
      "2026-04-31, a, 1, x",
      "2026-01-05, a, , x",
      "2026-01-05, a, 0x10, x",
      "\u{feff}2026-01-05, a, 1, x",
      "\u{feff}# exported",
    );
    expect(out).toEqual(["Total 0.0 hours, 6 skipped"]);
  });

  test("ignores an indented comment and reads fullwidth digits", () => {
    const out = report("  # exported by timeclock", "2026-01-05, a, \u{ff17}.\u{ff15}, x");
    expect(out).toEqual(["Week 2", "  a              7.5  X", "Total 7.5 hours, 0 skipped"]);
  });

  test("breaks lines at carriage returns, form feeds, and Unicode line separators", () => {
    const out = report(
      "2026-01-05, a, 1, x\r2026-01-05, b, 2, x\r",
      "\f2026-01-05, c, 3, x",
      "2026-01-05, d, 4, web\u{2028}redesign",
    );
    expect(out).toEqual([
      "Week 2",
      "  d              4.0  Web",
      "  c              3.0  X",
      "  b              2.0  X",
      "  a              1.0  X",
      "Total 10.0 hours, 1 skipped",
    ]);
  });

  test("capitalizes after punctuation and sorts projects by code point", () => {
    const out = report(
      "2026-01-05, a, 1, o'brien audit",
      "2026-01-05, a, 1, data-eng",
      "2026-01-05, a, 1, \u{1f680} launch",
      "2026-01-05, a, 1, \u{ff31}\u{ff21}",
    );
    expect(out[1]).toBe("  a              4.0  Data-Eng, O'Brien Audit, \u{ff31}\u{ff41}, \u{1f680} Launch");
  });

  test("breaks ties by lowercase code point, then input order, and pads by code point", () => {
    const out = report(
      "2026-01-05, zoe, 1, x",
      "2026-01-05, \u{141}ukasz, 1, x",
      "2026-01-05, \u{c9}mile, 1, x",
      "2026-01-05, bob, 1, x",
      "2026-01-05, Bob, 1, x",
      "2026-01-05, Ana \u{1f335}, 1, x",
    );
    expect(out.slice(1, -1)).toEqual([
      "  Ana \u{1f335}          1.0  X",
      "  bob            1.0  X",
      "  Bob            1.0  X",
      "  zoe            1.0  X",
      "  \u{c9}mile          1.0  X",
      "  \u{141}ukasz         1.0  X",
    ]);
  });

  test("adds the total in printed order, which decides its last digit", () => {
    const out = report("2026-01-05, a, 0.15, x", "2026-01-05, b, 0.35, x", "2026-01-05, c, 0.45, x");
    expect(out.at(-1)).toBe("Total 1.0 hours, 0 skipped");
  });

  test("rounds exact ties to even", () => {
    const out = report("2026-01-05, a, 8.25, x", "2026-01-05, b, 0.75, x");
    expect(out.slice(1, 3)).toEqual(["  a              8.2  X", "  b              0.8  X"]);
  });
});
