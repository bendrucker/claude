import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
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

// Every expected value below was printed by the Python version this replaced.
describe("matches the Python version", () => {
  const summary = (text: string): string => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped);
  };

  test("skips the first line of an export that starts with a byte order mark", () => {
    const bom = String.fromCodePoint(0xfeff);
    expect(summary(`${bom}2026-01-05, alice, 4, web\n2026-01-05, bob, 3, web\n`)).toBe(
      "Week 2\n  bob            3.0  Web\nTotal 3.0 hours, 1 skipped\n",
    );
  });

  test("handles odd line breaks, digits, dates, ties, and project names", () => {
    const text = [
      "2026-06-15, a, 8.25, o'brien audit\r2026-06-15, b, 1, data-eng\f2026-06-15, b, 1, ml-ops",
      "2026-06-15, c, , web",
      "2026-02-30, c, 1, web",
      "2026-06-15, d, ７.５, 🚀 launch",
      "2026-06-15, d, 0, ＱＡ",
      "  # note",
    ].join("\n");
    expect(summary(text)).toBe(
      [
        "Week 25",
        "  a              8.2  O'Brien Audit",
        "  d              7.5  Ｑａ, 🚀 Launch",
        "  b              2.0  Data-Eng, Ml-Ops",
        "Total 17.8 hours, 2 skipped",
        "",
      ].join("\n"),
    );
  });

  test("numbers weeks by ISO 8601 and keeps input order for names equal ignoring case", () => {
    expect(
      summary("2025-12-29, Bob, 1, web\n2026-01-04, bob, 1, web\n2027-01-01, Ana 🌵, 2, web\n"),
    ).toBe(
      [
        "Week 1",
        "  Bob            1.0  Web",
        "  bob            1.0  Web",
        "Week 53",
        "  Ana 🌵          2.0  Web",
        "Total 4.0 hours, 0 skipped",
        "",
      ].join("\n"),
    );
  });

  // SHA-256 of the month's reports, concatenated in file name order.
  test.each([
    ["2026-07", 67, "69eddcd2dfaec6cc279264a68e96ca4d87174e8c705a6f2ff32a92ebe94454ad"],
    ["2026-08", 67, "bade88d503b423bb66276fc120576504dca675503d7d44d76e0bd3ccc14c673e"],
    ["2026-09", 66, "bbe957ddee53728672f827dcac1a02e6b1db4585fafa0b58c84c3377dffafd82"],
  ])("reproduces the archived reports for %s", (month, count, digest) => {
    const files = [...new Bun.Glob(`${month}-[0-9][0-9][0-9].csv`).scanSync("ops/archive")].sort();
    expect(files).toHaveLength(count);
    const hash = createHash("sha256");
    for (const file of files) {
      hash.update(summary(new TextDecoder("utf-8", { ignoreBOM: true }).decode(readFileSync(`ops/archive/${file}`))));
    }
    expect(hash.digest("hex")).toBe(digest);
  });
});
