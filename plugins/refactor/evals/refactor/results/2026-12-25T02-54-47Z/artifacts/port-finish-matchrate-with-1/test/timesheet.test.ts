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

// Expected output here was produced by the Python implementation this module replaced.
describe("matches the Python report", () => {
  const report = (...lines: string[]): string[] => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped).trimEnd().split("\n");
  };
  const char = String.fromCodePoint;

  test("numbers weeks by ISO 8601", () => {
    expect(report("2026-01-04, a, 1, x", "2026-01-05, a, 1, x", "2027-01-01, a, 1, x")).toEqual([
      "Week 1",
      "  a              1.0  X",
      "Week 2",
      "  a              1.0  X",
      "Week 53",
      "  a              1.0  X",
      "Total 3.0 hours, 0 skipped",
    ]);
  });
  test("skips impossible dates and blank or hex hours", () => {
    expect(report("2026-02-29, a, 1, x", "2026-04-31, a, 1, x", "2026-01-05, a, , x", "2026-01-05, a, 0x10, x")).toEqual([
      "Total 0.0 hours, 4 skipped",
    ]);
  });
  test("ignores indented comments", () => {
    expect(report("  # exported by timeclock")).toEqual(["Total 0.0 hours, 0 skipped"]);
  });
  test("splits lines on form feeds, bare carriage returns, and Unicode separators", () => {
    const lines = ["2026-01-05, a, 1, x", "2026-01-05, a, 1, y", "2026-01-05, a, 1, z", "redesign"];
    expect(report(lines[0] + "\f" + lines[1] + "\r" + lines[2] + char(0x2028) + lines[3])).toEqual([
      "Week 2",
      "  a              3.0  X, Y, Z",
      "Total 3.0 hours, 1 skipped",
    ]);
  });
  test("skips a first line that starts with a byte order mark", () => {
    expect(report(char(0xfeff) + "2026-01-05, a, 1, x", "2026-01-05, b, 2, x")).toEqual([
      "Week 2",
      "  b              2.0  X",
      "Total 2.0 hours, 1 skipped",
    ]);
  });
  test("reads fullwidth digits", () => {
    expect(report(`2026-01-05, a, ${char(0xff17)}.${char(0xff15)}, x`).at(-1)).toBe("Total 7.5 hours, 0 skipped");
  });
  test("rounds exact ties to the even digit", () => {
    expect(report("2026-01-05, a, 8.25, x", "2026-01-05, b, 3.75, x")).toEqual([
      "Week 2",
      "  a              8.2  X",
      "  b              3.8  X",
      "Total 12.0 hours, 0 skipped",
    ]);
  });
  test("sums the total in printed order", () => {
    expect(report("2026-01-05, a, 0.05, x", "2026-01-05, b, 0.1, x", "2026-01-05, c, 1, x").at(-1)).toBe(
      "Total 1.2 hours, 0 skipped",
    );
  });
  test("capitalizes after punctuation and digits", () => {
    expect(report("2026-01-05, a, 1, o'brien audit", "2026-01-05, a, 1, ML-ops", "2026-01-05, a, 1, 3d")).toContain(
      "  a              3.0  3D, Ml-Ops, O'Brien Audit",
    );
  });
  test("orders tied names and projects by code point, and pads names by code point", () => {
    expect(
      report(
        "2026-01-05, Émile, 1, 🚀 launch",
        `2026-01-05, Émile, 1, ${char(0xff31)}`,
        "2026-01-05, zoe, 2, web",
        "2026-01-05, Ana 🌵, 2, web",
      ),
    ).toEqual([
      "Week 2",
      "  Ana 🌵          2.0  Web",
      "  zoe            2.0  Web",
      `  Émile          2.0  ${char(0xff31)}, 🚀 Launch`,
      "Total 6.0 hours, 0 skipped",
    ]);
  });
});
