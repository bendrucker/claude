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

// Expected output below was captured from the Python implementation this replaced.
describe("matches the Python report", () => {
  const report = (text: string) => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped);
  };

  test("ISO weeks, name order, padding, title case, rounding, and skipped rows", () => {
    const text = [
      "2026-01-05, bob, 1, web",
      "2026-01-05, Émile, 1, web",
      "2026-01-05, Ana 🌵, 1, 🚀 launch",
      "2026-01-05, Ana 🌵, 0, ＱＡ",
      "2026-01-05, Bob, 1, o'brien data-eng",
      "2024-12-30, zoe, 8.25, web",
      "20260106, zoe, ７.５, web",
      "2026-02-29, zoe, 1, web",
      "2026-01-05, zoe, , web",
      "2026-01-05, zoe, 0x10, web",
      "2026-01-05, zoe, 1_0, web",
      "  # note",
    ].join("\n");
    expect(report(text)).toBe(
      [
        "Week 1",
        "  zoe            8.2  Web",
        "Week 2",
        "  zoe           17.5  Web",
        "  Ana 🌵          1.0  Ｑａ, 🚀 Launch",
        "  bob            1.0  Web",
        "  Bob            1.0  O'Brien Data-Eng",
        "  Émile          1.0  Web",
        "Total 29.8 hours, 3 skipped",
        "",
      ].join("\n"),
    );
  });

  test("form feeds and bare carriage returns separate rows", () => {
    const text = "2026-01-05, al, 1, web\r2026-01-05, al, 2, web\n\f2026-01-05, al, 3, web";
    expect(report(text)).toBe("Week 2\n  al             6.0  Web\nTotal 6.0 hours, 0 skipped\n");
  });

  test("a row behind a byte order mark is skipped", () => {
    const mark = String.fromCodePoint(0xfeff);
    expect(report(`${mark}2026-01-05, al, 1, web\n`)).toBe("Total 0.0 hours, 1 skipped\n");
    expect(report(`${mark}# exported by timeclock\n`)).toBe("Total 0.0 hours, 1 skipped\n");
  });

  test("the command fails on invalid UTF-8 without printing a report", () => {
    const run = Bun.spawnSync(["bun", "src/timesheet.ts"], { stdin: Buffer.from("2026-01-05, \xff, 1, web\n", "latin1") });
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
