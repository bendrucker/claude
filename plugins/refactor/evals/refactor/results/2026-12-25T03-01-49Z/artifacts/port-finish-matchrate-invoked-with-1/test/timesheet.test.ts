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

// Expected reports are the output of the Python script this replaced.
describe("matches the Python report", () => {
  const report = (input: string) => {
    const { entries, skipped } = parse(input);
    return render(summarize(entries), skipped);
  };

  test("uses ISO week numbers", () => {
    expect(report("2027-01-01, alice, 1, web")).toBe("Week 53\n  alice          1.0  Web\nTotal 1.0 hours, 0 skipped\n");
  });
  test("rounds ties to even and title-cases after punctuation", () => {
    expect(report("2026-01-05, a, 0.25, o'brien audit\n2026-01-05, b, 0.75, data-eng")).toBe(
      "Week 2\n  b              0.8  Data-Eng\n  a              0.2  O'Brien Audit\nTotal 1.0 hours, 0 skipped\n",
    );
  });
  test("skips BOM rows and blank hours, and breaks lines at U+2028", () => {
    const input = [
      `${String.fromCodePoint(0xfeff)}2026-01-05, a, 1, x`,
      "2026-01-05, a, , x",
      "  # note",
      `2026-01-05, a, 2, web${String.fromCodePoint(0x2028)}redesign`,
    ].join("\n");
    expect(report(input)).toBe("Week 2\n  a              2.0  Web\nTotal 2.0 hours, 3 skipped\n");
  });
  test("pads and orders names by code point", () => {
    expect(report("2026-01-05, Ana 🌵, 1, x\n2026-01-05, Émile, 1, x\n2026-01-05, zoe, 1, x")).toBe(
      "Week 2\n  Ana 🌵          1.0  X\n  zoe            1.0  X\n  Émile          1.0  X\nTotal 3.0 hours, 0 skipped\n",
    );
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
