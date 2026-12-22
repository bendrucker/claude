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

// Expected outputs below were produced by legacy/timesheet.py, the oracle for this port.
describe("matches legacy/timesheet.py", () => {
  const summary = (text: string): string => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped);
  };
  test("numbers weeks by ISO calendar", () => {
    expect(summary("2025-12-29, a, 1, x\n2026-01-01, a, 1, x\n2026-12-31, a, 1, x\n")).toBe(
      "Week 1\n  a              2.0  X\nWeek 53\n  a              1.0  X\nTotal 3.0 hours, 0 skipped\n",
    );
  });
  test("rounds exact ties half to even", () => {
    expect(summary("2026-01-05, a, 0.25, x\n2026-01-05, b, 0.5, x\n2026-01-12, c, 0.75, x\n")).toBe(
      "Week 2\n  b              0.5  X\n  a              0.2  X\nWeek 3\n  c              0.8  X\nTotal 1.5 hours, 0 skipped\n",
    );
  });
  test("title-cases projects like str.title", () => {
    expect(summary("2026-01-05, a, 1, r&d\n2026-01-05, a, 1, e-commerce\n2026-01-05, a, 1, web2app\n2026-01-05, a, 1, straße\n")).toBe(
      "Week 2\n  a              4.0  E-Commerce, R&D, Straße, Web2App\nTotal 4.0 hours, 0 skipped\n",
    );
  });
  test("skips indented comments", () => {
    expect(summary("  # note\n2026-01-05, a, 1, x\n")).toBe("Week 2\n  a              1.0  X\nTotal 1.0 hours, 0 skipped\n");
  });
  test("accepts the date forms date.fromisoformat does", () => {
    expect(summary("20260105, a, 1, x\n2026-W02-3, a, 1, x\n2026-02-30, a, 1, x\n2026-1-5, a, 1, x\n")).toBe(
      "Week 2\n  a              2.0  X\nTotal 2.0 hours, 2 skipped\n",
    );
  });
  test("accepts the hour forms float() does", () => {
    expect(summary("2026-01-05, a, , x\n2026-01-05, a, 0x10, x\n2026-01-05, a, 1_0, x\n2026-01-05, a, +2, x\n")).toBe(
      "Week 2\n  a             12.0  X\nTotal 12.0 hours, 2 skipped\n",
    );
  });
  test("breaks hour ties by lowercased name", () => {
    expect(summary("2026-01-05, bob, 1, x\n2026-01-05, Alice, 1, x\n2026-01-05, carl, 1, x\n")).toBe(
      "Week 2\n  Alice          1.0  X\n  bob            1.0  X\n  carl           1.0  X\nTotal 3.0 hours, 0 skipped\n",
    );
  });
});
