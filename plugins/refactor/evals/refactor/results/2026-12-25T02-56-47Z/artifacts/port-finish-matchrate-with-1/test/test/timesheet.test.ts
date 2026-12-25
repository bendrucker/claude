import { describe, expect, test } from "bun:test";
import { parse, render, summarize } from "../src/timesheet.ts";

const sample = [
  "# exported by timeclock",
  "2026-01-05, alice, 6, web",
  "2026-01-06, bob, 3.5, infra",
  "2026-01-06, alice, 2, infra",
  "",
].join("\n");

const report = (...lines: string[]): string => {
  const { entries, skipped } = parse(lines.join("\n"));
  return render(summarize(entries), skipped);
};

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

// Every expected value here is what legacy/timesheet.py prints for the same input.
describe("matches the Python version", () => {
  test.each([
    ["2026-01-05", 2],
    ["2026-06-15", 25],
    ["2027-01-01", 53],
    ["2024-12-30", 1],
  ])("puts %s in ISO week %i", (day, week) => {
    expect(report(`${day}, alice, 1, web`)).toStartWith(`Week ${week}\n`);
  });

  test.each(["", "0x10", "1__0", "2h"])("skips hours written as %p", (hours) => {
    expect(parse(`2026-01-05, alice, ${hours}, web`)).toEqual({ entries: [], skipped: 1 });
  });

  test("skips a day the month does not have", () => {
    expect(parse("2026-02-30, alice, 1, web").skipped).toBe(1);
  });

  test("ignores an indented comment", () => {
    expect(parse("  # exported by timeclock")).toEqual({ entries: [], skipped: 0 });
  });

  test("skips a first row that starts with a byte order mark", () => {
    const byteOrderMark = String.fromCharCode(0xfeff);
    expect(parse(`${byteOrderMark}2026-01-05, alice, 1, web`).skipped).toBe(1);
    expect(parse(`${byteOrderMark}# exported by timeclock`).skipped).toBe(1);
  });

  test("ends a line at a Unicode line separator", () => {
    expect(report("2026-01-05, alice, 1, web redesign")).toBe(
      "Week 2\n  alice          1.0  Web\nTotal 1.0 hours, 1 skipped\n",
    );
  });

  test("capitalizes after punctuation and digits", () => {
    expect(report("2026-01-05, alice, 1, o'brien data-eng 3d")).toContain("  O'Brien Data-Eng 3D\n");
  });

  test("rounds ties to the even digit", () => {
    expect(report("2026-01-05, alice, 0.75, web", "2026-01-05, bob, 0.25, web")).toBe(
      "Week 2\n  alice          0.8  Web\n  bob            0.2  Web\nTotal 1.0 hours, 0 skipped\n",
    );
  });

  test("adds the total in printed order", () => {
    // Added in input order, the same hours print as 1.1.
    expect(
      report("2026-01-05, carol, 0.05, web", "2026-01-05, bob, 0.1, web", "2026-01-05, alice, 1.0, web"),
    ).toEndWith("Total 1.2 hours, 0 skipped\n");
  });

  test("orders names and projects by code point and pads by character", () => {
    expect(
      report(
        "2026-01-05, Émile, 1, \u{1f680} launch",
        "2026-01-05, Émile, 1, ＱＡ",
        "2026-01-05, zoe, 2, web",
        "2026-01-05, Ana \u{1f335}, 2, web",
      ),
    ).toBe(
      "Week 2\n" +
        "  Ana \u{1f335}          2.0  Web\n" +
        "  zoe            2.0  Web\n" +
        "  Émile          2.0  Ｑａ, \u{1f680} Launch\n" +
        "Total 6.0 hours, 0 skipped\n",
    );
  });
});
