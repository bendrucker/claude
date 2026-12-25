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

// Expected values are the output of the Python script this module replaced.
describe("matches the Python version", () => {
  const summary = (text: string): string => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped);
  };
  const day = "2026-01-05";
  const cases: [name: string, input: string, output: string][] = [
    [
      "uses ISO weeks, including across a year boundary",
      "2026-06-15, a, 1, x\n2027-01-01, a, 1, x\n2024-12-30, a, 1, x",
      "Week 1\n  a              1.0  X\nWeek 25\n  a              1.0  X\nWeek 53\n  a              1.0  X\nTotal 3.0 hours, 0 skipped\n",
    ],
    [
      "accepts compact and week dates, and rejects impossible ones",
      "20260105, a, 1, x\n2026-W02-1, a, 1, x\n2026-02-30, a, 1, x\n2026-1-5, a, 1, x",
      "Week 2\n  a              2.0  X\nTotal 2.0 hours, 2 skipped\n",
    ],
    [
      "splits lines at form feeds and lone carriage returns",
      `${day}, a, 1, x\r${day}, b, 2, x\f${day}, c, 3, x\u{2028}web`,
      "Week 2\n  c              3.0  X\n  b              2.0  X\n  a              1.0  X\nTotal 6.0 hours, 1 skipped\n",
    ],
    [
      "ignores indented comments and skips a line behind a byte order mark",
      `\u{feff}${day}, a, 1, x\n  # a, b, c, d\n${day}, b, 1, x`,
      "Week 2\n  b              1.0  X\nTotal 1.0 hours, 1 skipped\n",
    ],
    [
      "skips blank and hex hours, and reads full-width digits",
      `${day}, a, , x\n${day}, a, 0x10, x\n${day}, a, \u{ff17}.\u{ff15}, x`,
      "Week 2\n  a              7.5  X\nTotal 7.5 hours, 2 skipped\n",
    ],
    [
      "rounds exact ties to the even digit",
      `${day}, a, 6.25, x\n${day}, b, 2.75, x`,
      "Week 2\n  a              6.2  X\n  b              2.8  X\nTotal 9.0 hours, 0 skipped\n",
    ],
    [
      "breaks ties by case-insensitive code point, not by locale",
      `${day}, \u{c9}mile, 1, x\n${day}, frank, 1, x\n${day}, Bob, 1, x\n${day}, alice, 1, x`,
      "Week 2\n  alice          1.0  X\n  Bob            1.0  X\n  frank          1.0  X\n  \u{c9}mile          1.0  X\nTotal 4.0 hours, 0 skipped\n",
    ],
    [
      "capitalizes after punctuation",
      `${day}, a, 1, data-eng\n${day}, a, 1, bob's WEB`,
      "Week 2\n  a              2.0  Bob'S Web, Data-Eng\nTotal 2.0 hours, 0 skipped\n",
    ],
    [
      "pads names and sorts projects by code point",
      `${day}, Ana \u{1f335}, 1, \u{1f680} launch\n${day}, Ana \u{1f335}, 1, \u{ff11}\u{ff01}`,
      "Week 2\n  Ana \u{1f335}          2.0  \u{ff11}\u{ff01}, \u{1f680} Launch\nTotal 2.0 hours, 0 skipped\n",
    ],
    [
      "adds the total in printed order",
      `${day}, a, 0.05, x\n${day}, b, 0.1, x\n${day}, c, 1, x`, // 1.1 when added in input order
      "Week 2\n  c              1.0  X\n  b              0.1  X\n  a              0.1  X\nTotal 1.2 hours, 0 skipped\n",
    ],
  ];
  test.each(cases)("%s", (_name, input, output) => {
    expect(summary(input)).toBe(output);
  });

  test("fails on malformed UTF-8 without printing a summary", () => {
    const run = Bun.spawnSync(["bun", "src/timesheet.ts"], {
      stdin: Buffer.from([...Buffer.from(`${day}, a, 1, `), 0xff]),
    });
    expect(run.exitCode).toBe(1);
    expect(run.stdout.toString()).toBe("");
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
