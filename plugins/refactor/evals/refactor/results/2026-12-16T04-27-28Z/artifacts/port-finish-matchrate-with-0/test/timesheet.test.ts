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

// Behaviors of legacy/timesheet.py that real exports in ops/archive depend on.
describe("parity with legacy/timesheet.py", () => {
  const summary = (text: string): string => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped);
  };
  const BOM = String.fromCodePoint(0xfeff);
  const fullwidth = (s: string): string => s.replace(/[0-9]/g, (c) => String.fromCodePoint(c.codePointAt(0)! + 0xfee0));

  test("uses ISO week numbers", () => {
    expect(summary("2026-03-30, a, 1, web\n2026-01-01, a, 1, web\n")).toStartWith("Week 1\n");
    expect(summary("2026-03-30, a, 1, web\n")).toStartWith("Week 14\n");
  });
  test("treats indented lines starting with # as comments", () => {
    expect(parse("  # exported by timeclock\n").skipped).toBe(0);
  });
  test("keeps a byte-order mark, which makes the first line skipped", () => {
    expect(parse(`${BOM}2026-01-05, a, 1, web\n`).skipped).toBe(1);
    expect(parse(`${BOM}# exported\n`).skipped).toBe(1);
  });
  test("reads full-width digits as hours", () => {
    expect(parse(`2026-01-05, a, ${fullwidth("7.5")}, web\n`).entries[0].hours).toBe(7.5);
  });
  test("accepts Python float spellings and rejects JS-only ones", () => {
    expect(parse("2026-01-05, a, 1_0, web\n").entries[0].hours).toBe(10);
    expect(parse("2026-01-05, a, 0x10, web\n2026-01-05, a, , web\n").skipped).toBe(2);
  });
  test("rounds .x5 ties half-to-even like Python", () => {
    expect(summary("2026-01-05, a, 0.25, web\n")).toContain("  0.2  Web");
  });
  test("title-cases projects like str.title()", () => {
    expect(summary("2026-01-05, a, 1, o'brien audit\n2026-01-05, a, 1, data-eng\n")).toContain("Data-Eng, O'Brien Audit");
  });
  test("sums the total in printed order", () => {
    expect(summary("2026-01-05, b, 0.1, web\n2026-01-05, a, 0.2, web\n2026-01-05, c, 0.3, web\n")).toEndWith(
      "Total 0.6 hours, 0 skipped\n",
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
