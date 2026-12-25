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

// Every expected value below is what the original Python version printed for the same input.
describe("matches the Python version", () => {
  const report = (text: string) => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped);
  };
  const cases: [name: string, input: string, expected: string][] = [
    [
      "numbers weeks by ISO 8601, across year boundaries",
      "2026-01-05,a,1,web\n2027-01-01,a,1,web\n2024-12-30,a,2,web",
      "Week 1\n  a              2.0  Web\nWeek 2\n  a              1.0  Web\nWeek 53\n  a              1.0  Web\nTotal 4.0 hours, 0 skipped\n",
    ],
    [
      "skips days that do not exist",
      "2026-02-29,a,1,web\n2026-04-31,a,1,web",
      "Total 0.0 hours, 2 skipped\n",
    ],
    [
      "accepts compact and week dates",
      "20260105,a,1,web\n2026-W02-1,a,1,web",
      "Week 2\n  a              2.0  Web\nTotal 2.0 hours, 0 skipped\n",
    ],
    [
      "skips empty and hex hours, and reads full-width digits and underscores",
      "2026-01-05,a,,web\n2026-01-05,a,0x10,web\n2026-01-05,a,７.５,web\n2026-01-05,a,1_0,web",
      "Week 2\n  a             17.5  Web\nTotal 17.5 hours, 2 skipped\n",
    ],
    [
      "ignores indented comments",
      "  # exported by timeclock\n2026-01-05,a,1,web",
      "Week 2\n  a              1.0  Web\nTotal 1.0 hours, 0 skipped\n",
    ],
    [
      "counts a first line that starts with a byte order mark as skipped",
      "\u{feff}2026-01-05,a,1,web\n2026-01-05,a,2,web",
      "Week 2\n  a              2.0  Web\nTotal 2.0 hours, 1 skipped\n",
    ],
    [
      "splits lines on a lone carriage return",
      "2026-01-05,a,1,web\r2026-01-05,b,2,web",
      "Week 2\n  b              2.0  Web\n  a              1.0  Web\nTotal 3.0 hours, 0 skipped\n",
    ],
    [
      "capitalizes after punctuation",
      "2026-01-05,a,1,o'brien audit\n2026-01-05,a,1,data-eng",
      "Week 2\n  a              2.0  Data-Eng, O'Brien Audit\nTotal 2.0 hours, 0 skipped\n",
    ],
    [
      "breaks ties by lowercase code point, then input order",
      "2026-01-05,Émile,1,web\n2026-01-05,zoe,1,web\n2026-01-05,bob,1,web\n2026-01-05,Bob,1,web",
      "Week 2\n  bob            1.0  Web\n  Bob            1.0  Web\n  zoe            1.0  Web\n  Émile          1.0  Web\nTotal 4.0 hours, 0 skipped\n",
    ],
    [
      "sorts projects by code point and pads emoji names by character",
      "2026-01-05,Ana \u{1f335},1,\u{1f680} launch\n2026-01-05,Ana \u{1f335},1,ＱＡ",
      "Week 2\n  Ana \u{1f335}          2.0  Ｑａ, \u{1f680} Launch\nTotal 2.0 hours, 0 skipped\n",
    ],
    [
      "rounds exact ties to the even digit",
      "2026-01-05,a,0.25,web\n2026-01-05,b,8.25,web\n2026-01-05,c,3.75,web",
      "Week 2\n  b              8.2  Web\n  c              3.8  Web\n  a              0.2  Web\nTotal 12.2 hours, 0 skipped\n",
    ],
    [
      "adds the total in printed order",
      "2026-01-05,a,0.35,web\n2026-01-05,b,1.1,web\n2026-01-05,c,2.2,web",
      "Week 2\n  c              2.2  Web\n  b              1.1  Web\n  a              0.3  Web\nTotal 3.7 hours, 0 skipped\n",
    ],
  ];
  for (const [name, input, expected] of cases) {
    test(name, () => expect(report(input)).toBe(expected));
  }

  test("fails on invalid UTF-8 without printing a report", () => {
    const run = Bun.spawnSync(["bun", "src/timesheet.ts"], { stdin: Buffer.from("2026-01-05,\xc9mile,1,web\n", "latin1") });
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
