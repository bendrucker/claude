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

// Every expected report below is the output of legacy/timesheet.py for the same input.
describe("matches the Python report", () => {
  const cases: [name: string, input: string, report: string[]][] = [
    [
      "ISO weeks, including days that belong to a neighbouring year's week",
      "2026-01-04,a,1,x\n2026-01-05,a,1,x\n2027-01-01,a,1,x\n2025-12-29,a,1,x\n",
      ["Week 1", "  a              2.0  X", "Week 2", "  a              1.0  X", "Week 53", "  a              1.0  X", "Total 4.0 hours, 0 skipped"],
    ],
    [
      "compact and week dates",
      "20260105,a,1,x\n2026-W02-3,a,1,x\n2026W02,a,1,x\n",
      ["Week 2", "  a              3.0  X", "Total 3.0 hours, 0 skipped"],
    ],
    [
      "days that do not exist are skipped",
      "2026-02-29,a,1,x\n2026-04-31,a,1,x\n2024-02-29,a,1,x\n2025-W53-1,a,1,x\n",
      ["Week 9", "  a              1.0  X", "Total 1.0 hours, 3 skipped"],
    ],
    [
      "blank and hexadecimal hours are skipped, full-width digits are read",
      "2026-01-05,a,,x\n2026-01-05,a,0x10,x\n2026-01-05,a,７.５,x\n",
      ["Week 2", "  a              7.5  X", "Total 7.5 hours, 2 skipped"],
    ],
    [
      "form feeds, lone carriage returns and CRLF end a line",
      "2026-01-05,a,1,x\f2026-01-05,a,2,y\r2026-01-05,a,4,z\r\n2026-01-05,a,8,w",
      ["Week 2", "  a             15.0  W, X, Y, Z", "Total 15.0 hours, 0 skipped"],
    ],
    [
      "a line that starts with a byte order mark is skipped, an indented comment is not counted",
      "\u{feff}# exported by timeclock\n  # note\n2026-01-05,a,1,x\n",
      ["Week 2", "  a              1.0  X", "Total 1.0 hours, 1 skipped"],
    ],
    [
      "exact ties round to the even digit",
      "2026-01-05,a,0.25,x\n2026-01-05,b,0.75,x\n2026-01-05,c,8.25,x\n",
      ["Week 2", "  c              8.2  X", "  b              0.8  X", "  a              0.2  X", "Total 9.2 hours, 0 skipped"],
    ],
    [
      "the total adds people in report order",
      "2026-01-05,a,0.05,x\n2026-01-05,b,0.35,x\n2026-01-05,c,0.15,x\n",
      ["Week 2", "  b              0.3  X", "  c              0.1  X", "  a              0.1  X", "Total 0.6 hours, 0 skipped"],
    ],
    [
      "project names are title-cased at every letter run",
      "2026-01-05,a,1,o'brien audit\n2026-01-05,a,1,data-eng\n2026-01-05,a,1,web2go\n2026-01-05,a,1,ＱＡ\n2026-01-05,a,1,\u{1f680} launch\n",
      ["Week 2", "  a              5.0  Data-Eng, O'Brien Audit, Web2Go, Ｑａ, \u{1f680} Launch", "Total 5.0 hours, 0 skipped"],
    ],
    [
      "equal hours sort by lowercase code point, and names pad by character",
      "2026-01-05,Émile,1,x\n2026-01-05,zoe,1,x\n2026-01-05,bob,1,x\n2026-01-05,Bob,1,x\n2026-01-05,Ana \u{1f335},1,x\n",
      ["Week 2", "  Ana \u{1f335}          1.0  X", "  bob            1.0  X", "  Bob            1.0  X", "  zoe            1.0  X", "  Émile          1.0  X", "Total 5.0 hours, 0 skipped"],
    ],
  ];
  test.each(cases)("%s", (_, input, report) => {
    const { entries, skipped } = parse(input);
    expect(render(summarize(entries), skipped)).toBe(report.join("\n") + "\n");
  });

  test("invalid UTF-8 fails the run and prints no report", () => {
    const run = Bun.spawnSync(["bun", "src/timesheet.ts"], { stdin: Buffer.from("2026-01-05,a,1,\xff\n", "latin1") });
    expect(run.exitCode).toBe(1);
    expect(run.stdout.toString()).toBe("");
  });
});
