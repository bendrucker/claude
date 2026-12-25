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

// Expected reports were produced by the Python version this replaced.
describe("report", () => {
  const report = (text: string) => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped).trimEnd().split("\n");
  };
  const char = String.fromCodePoint;

  test("uses ISO weeks, including across a year boundary", () => {
    expect(report("2026-03-30,a,1,p\n2025-12-29,a,1,p\n2027-01-03,a,1,p\n2023-01-01,a,1,p")).toEqual([
      "Week 1",
      "  a              1.0  P",
      "Week 14",
      "  a              1.0  P",
      "Week 52",
      "  a              1.0  P",
      "Week 53",
      "  a              1.0  P",
      "Total 4.0 hours, 0 skipped",
    ]);
  });

  test("reads every ISO date form and skips days that do not exist", () => {
    const text = ["20260105", "2026010512", "2026-W02", "2026W021", "2026-02-29", "2025-W53-1", "2026-1-5"]
      .map((day) => `${day},a,1,p`)
      .join("\n");
    expect(report(text)).toEqual(["Week 2", "  a              4.0  P", "Total 4.0 hours, 3 skipped"]);
  });

  test("skips blank and hex hours, and reads underscores and fullwidth digits", () => {
    expect(report("2026-01-05,a,,p\n2026-01-05,a,0x10,p\n2026-01-05,a,1_0,p\n2026-01-05,a,7.5,p")).toEqual([
      "Week 2",
      "  a             17.5  P",
      "Total 17.5 hours, 2 skipped",
    ]);
  });

  test("rounds exact ties to the even digit", () => {
    expect(report("2026-01-05,a,8.25,p\n2026-01-05,b,3.75,p\n2026-01-05,c,0.35,p\n2026-01-05,d,-0.25,p")).toEqual([
      "Week 2",
      "  a              8.2  P",
      "  b              3.8  P",
      "  c              0.3  P",
      "  d             -0.2  P",
      "Total 12.1 hours, 0 skipped",
    ]);
  });

  test("adds the total in printed order", () => {
    // Added in the order the lines appear, the same hours come to 0.9.
    expect(report("2026-01-05,a,0.05,p\n2026-01-05,b,0.15,p\n2026-01-05,c,0.75,p").at(-1)).toBe(
      "Total 1.0 hours, 0 skipped",
    );
  });

  test("capitalizes after punctuation and digits", () => {
    expect(report("2026-01-05,a,1,o'brien audit\n2026-01-05,a,1,data-eng\n2026-01-05,a,1,ml2OPS\n2026-01-05,a,1,ßeta")[1]).toBe(
      "  a              4.0  Data-Eng, Ml2Ops, O'Brien Audit, Sseta",
    );
  });

  test("orders ties by lowercase name, then by first appearance", () => {
    expect(report("2026-01-05,Émile,1,p\n2026-01-05,Bob,1,p\n2026-01-05,zed,1,p\n2026-01-05,bob,1,p").slice(1, 5)).toEqual([
      "  Bob            1.0  P",
      "  bob            1.0  P",
      "  zed            1.0  P",
      "  Émile          1.0  P",
    ]);
  });

  test("orders and pads by code point", () => {
    expect(report("2026-01-05,Ana 🌍,1,🚀\n2026-01-05,Ana 🌍,1,A")).toEqual([
      "Week 2",
      "  Ana 🌍          2.0  A, 🚀",
      "Total 2.0 hours, 0 skipped",
    ]);
  });

  test("ends lines at carriage returns, form feeds, and Unicode separators", () => {
    expect(report(`2026-01-05,a,1,p\r2026-01-05,a,1,p\f2026-01-05,a,1,web${char(0x2028)}redesign`)).toEqual([
      "Week 2",
      "  a              3.0  P, Web",
      "Total 3.0 hours, 1 skipped",
    ]);
  });

  test("skips an indented comment silently, but counts a first line with a byte order mark", () => {
    expect(report("  # note").at(-1)).toBe("Total 0.0 hours, 0 skipped");
    expect(report(`${char(0xfeff)}2026-01-05,a,1,p`).at(-1)).toBe("Total 0.0 hours, 1 skipped");
  });
});

describe("command", () => {
  const run = (input: Buffer) => Bun.spawnSync(["bun", "src/timesheet.ts"], { stdin: input });

  test("reads standard input", () => {
    expect(run(Buffer.from(sample)).stdout.toString()).toEndWith("Total 11.5 hours, 0 skipped\n");
  });
  test("fails without a report on invalid UTF-8", () => {
    const result = run(Buffer.from([0x23, 0xff]));
    expect(result.exitCode).toBe(1);
    expect(result.stdout.toString()).toBe("");
  });
});
