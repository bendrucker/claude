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

// Expected values here are the output of the Python script this was ported from.
describe("matches the Python version", () => {
  const run = (...lines: string[]): string => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped);
  };
  const total = (...lines: string[]): string => run(...lines).trimEnd().split("\n").at(-1)!;

  test.each([
    ["2026-01-04", 1],
    ["2026-01-05", 2],
    ["2027-01-01", 53],
    ["2025-12-29", 1],
    ["20260105", 2],
    ["2026-W02-1", 2],
  ])("%s is in ISO week %i", (day, week) => {
    expect(run(`${day}, alice, 1, web`)).toStartWith(`Week ${week}\n`);
  });

  test("rejects days that are not on the calendar", () => {
    expect(total("2026-02-30, alice, 1, web")).toBe("Total 0.0 hours, 1 skipped");
  });

  test.each([
    ["", 1],
    ["0x10", 1],
    ["1_000", 0],
    ["７.５", 0],
  ])("hours of %p skip %i lines", (hours, skipped) => {
    expect(parse(`2026-01-05, alice, ${hours}, web`).skipped).toBe(skipped);
  });

  test("rounds exact ties to the even digit", () => {
    expect(total("2026-01-05, alice, 8.25, web")).toBe("Total 8.2 hours, 0 skipped");
    expect(total("2026-01-05, alice, 3.75, web")).toBe("Total 3.8 hours, 0 skipped");
  });

  test("ends lines at form feeds and bare carriage returns", () => {
    expect(total("2026-01-05, alice, 1, web\r2026-01-05, bob, 2, web\f2026-01-05, dan, 3, web")).toBe(
      "Total 6.0 hours, 0 skipped",
    );
  });

  test("ignores indented comments", () => {
    expect(total("  # exported by timeclock")).toBe("Total 0.0 hours, 0 skipped");
  });

  test("counts a first line with a byte order mark as skipped", () => {
    expect(total(`${String.fromCodePoint(0xfeff)}# exported by timeclock`)).toBe("Total 0.0 hours, 1 skipped");
  });

  test("capitalizes after any non-letter and sorts by code point", () => {
    expect(
      run(
        "2026-01-05, Ana 🌍, 1, web",
        "2026-01-05, Ana 🌍, 1, data-eng",
        "2026-01-05, Ana 🌍, 1, o'brien audit",
        "2026-01-05, Ana 🌍, 1, 🚀 launch",
        "2026-01-05, Ana 🌍, 1, ＱＡ",
      ),
    ).toBe("Week 2\n  Ana 🌍          5.0  Data-Eng, O'Brien Audit, Web, Ｑａ, 🚀 Launch\nTotal 5.0 hours, 0 skipped\n");
  });

  test("breaks ties on lowercased name, then input order", () => {
    const out = run(
      "2026-01-05, Émile, 1, web",
      "2026-01-05, bob, 1, web",
      "2026-01-05, zoe, 1, web",
      "2026-01-05, Bob, 1, web",
    );
    expect(out.match(/^ {2}\S+/gm)).toEqual(["  bob", "  Bob", "  zoe", "  Émile"]);
  });
});
