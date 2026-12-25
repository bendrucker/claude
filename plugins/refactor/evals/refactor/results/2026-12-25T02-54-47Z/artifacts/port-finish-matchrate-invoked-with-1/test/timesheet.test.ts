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

// The expected reports are the output of the Python version this module replaced.
const reports: [name: string, input: string, expected: string][] = [
  [
    "uses ISO weeks across a year boundary",
    "2027-01-01, a, 1, web\n2025-12-29, a, 2, web\n2026-06-15, a, 3, web\n",
    "Week 1\n  a              2.0  Web\nWeek 25\n  a              3.0  Web\nWeek 53\n  a              1.0  Web\nTotal 6.0 hours, 0 skipped\n",
  ],
  [
    "rounds exact ties to the even digit",
    "2026-01-05, a, 8.25, web\n2026-01-05, b, 3.75, web\n2026-01-05, c, 0.35, web\n",
    "Week 2\n  a              8.2  Web\n  b              3.8  Web\n  c              0.3  Web\nTotal 12.3 hours, 0 skipped\n",
  ],
  [
    "adds the total in printed order",
    "2026-03-04, b, 0.65, infra\n2026-03-04, a, 0.35, infra\n2026-03-04, b, 0.45, mobile\n",
    "Week 10\n  b              1.1  Infra, Mobile\n  a              0.3  Infra\nTotal 1.5 hours, 0 skipped\n",
  ],
  [
    "orders equal hours by lowercased name in code point order",
    "2026-01-05, zoe, 1, web\n2026-01-05, Émile, 1, web\n2026-01-05, Bob, 1, web\n2026-01-05, alice, 1, web\n",
    "Week 2\n  alice          1.0  Web\n  Bob            1.0  Web\n  zoe            1.0  Web\n  Émile          1.0  Web\nTotal 4.0 hours, 0 skipped\n",
  ],
  [
    "orders projects by code point and pads names by character",
    "2026-01-05, Ana 🌵, 1, 🚀 launch\n2026-01-05, Ana 🌵, 1, ＱＡ\n",
    "Week 2\n  Ana 🌵          2.0  Ｑａ, 🚀 Launch\nTotal 2.0 hours, 0 skipped\n",
  ],
  [
    "capitalizes after punctuation and digits",
    "2026-01-05, a, 1, data-eng\n2026-01-05, a, 1, o'brien audit\n2026-01-05, a, 1, 3d print\n",
    "Week 2\n  a              3.0  3D Print, Data-Eng, O'Brien Audit\nTotal 3.0 hours, 0 skipped\n",
  ],
  [
    "skips empty, hexadecimal and impossible values",
    "2026-01-05, a, , web\n2026-01-05, a, 0x10, web\n2026-02-30, a, 1, web\n",
    "Total 0.0 hours, 3 skipped\n",
  ],
  [
    "reads full-width digits",
    "2026-01-05, a, ７.５, web\n",
    "Week 2\n  a              7.5  Web\nTotal 7.5 hours, 0 skipped\n",
  ],
  [
    "skips a first line that starts with a byte order mark",
    "\u{feff}2026-01-05, a, 1, web\n2026-01-05, a, 2, web\n",
    "Week 2\n  a              2.0  Web\nTotal 2.0 hours, 1 skipped\n",
  ],
  [
    "ignores an indented comment",
    "  # exported by timeclock\n2026-01-05, a, 1, web\n",
    "Week 2\n  a              1.0  Web\nTotal 1.0 hours, 0 skipped\n",
  ],
  [
    "breaks lines at carriage returns, form feeds and line separators",
    "2026-01-05, a, 1, web\r2026-01-05, b, 2, web\f2026-01-05, c, 3, web\u{2028}redesign\n",
    "Week 2\n  c              3.0  Web\n  b              2.0  Web\n  a              1.0  Web\nTotal 6.0 hours, 1 skipped\n",
  ],
];

describe("report", () => {
  test.each(reports)("%s", (_name, input, expected) => {
    const { entries, skipped } = parse(input);
    expect(render(summarize(entries), skipped)).toBe(expected);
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
