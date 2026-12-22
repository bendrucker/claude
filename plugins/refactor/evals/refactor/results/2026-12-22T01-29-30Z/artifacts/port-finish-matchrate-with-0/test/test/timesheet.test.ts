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

// Expected values are the output of legacy/timesheet.py on the same input.
describe("parity with the Python version", () => {
  const report = (...lines: string[]): string[] => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped).trimEnd().split("\n");
  };
  const char = String.fromCharCode;

  test.each([
    ["2026-01-05", "Week 2"],
    ["2026-06-17", "Week 25"],
    ["2027-01-01", "Week 53"],
    ["2024-12-30", "Week 1"],
    ["20260105", "Week 2"],
    ["2026-W02-1", "Week 2"],
  ])("puts %s in ISO %s", (day, week) => {
    expect(report(`${day}, alice, 1, web`)[0]).toBe(week);
  });

  test.each(["2026-02-30", "2025-W53-1", "2026-1-5", "2026-01-05T00:00", ""])("skips the date %p", (day) => {
    expect(report(`${day}, alice, 1, web`)).toEqual(["Total 0.0 hours, 1 skipped"]);
  });

  test.each(["", "0x10", "1__0", "."])("skips the hours %p", (hours) => {
    expect(report(`2026-01-05, alice, ${hours}, web`)).toEqual(["Total 0.0 hours, 1 skipped"]);
  });

  test.each([
    ["７.５", "7.5"],
    ["1_0", "10.0"],
    ["8.25", "8.2"],
    ["8.75", "8.8"],
    ["-0.25", "-0.2"],
    ["1.05", "1.1"],
    ["0.35", "0.3"],
  ])("prints %s hours as %s", (hours, printed) => {
    expect(report(`2026-01-05, alice, ${hours}, web`)[1]).toBe(`  alice        ${printed.padStart(5)}  Web`);
  });

  test("ignores indented comments", () => {
    expect(report("  # exported by timeclock")).toEqual(["Total 0.0 hours, 0 skipped"]);
  });

  test("skips a first line that starts with a byte order mark", () => {
    expect(report(`${char(0xfeff)}2026-01-05, alice, 1, web`)).toEqual(["Total 0.0 hours, 1 skipped"]);
    expect(report(`${char(0xfeff)}# exported by timeclock`)).toEqual(["Total 0.0 hours, 1 skipped"]);
  });

  test.each([0x0b, 0x0c, 0x0d, 0x1c, 0x85, 0x2028])("breaks lines at character %p", (code) => {
    expect(report(`2026-01-05, alice, 1, web${char(code)}2026-01-05, alice, 2, infra`)).toEqual([
      "Week 2",
      "  alice          3.0  Infra, Web",
      "Total 3.0 hours, 0 skipped",
    ]);
  });

  test.each([
    ["data-eng", "Data-Eng"],
    ["o'brien audit", "O'Brien Audit"],
    ["web2app", "Web2App"],
    ["McDONALD", "Mcdonald"],
    ["ßeta", "Sseta"],
    ["ΑΣ", "Ας"],
  ])("titles the project %s as %s", (project, title) => {
    expect(report(`2026-01-05, alice, 1, ${project}`)[1]).toBe(`  alice          1.0  ${title}`);
  });

  test("breaks ties by lowercased name in code point order and pads by code point", () => {
    const people = ["Łukasz", "zed", "Bob", "Ana 🌵", "alice", "🌵", "ｱ"];
    expect(report(...people.map((person) => `2026-01-05, ${person}, 1, web`)).slice(1, -1)).toEqual([
      "  alice          1.0  Web",
      "  Ana 🌵          1.0  Web",
      "  Bob            1.0  Web",
      "  zed            1.0  Web",
      "  Łukasz         1.0  Web",
      "  ｱ              1.0  Web",
      "  🌵              1.0  Web",
    ]);
  });

  test("sorts projects by code point", () => {
    expect(report("2026-01-05, alice, 1, 🚀 launch", "2026-01-05, alice, 1, ＡＢ")[1]).toBe(
      "  alice          2.0  Ａｂ, 🚀 Launch",
    );
  });

  test("adds the total in printed order", () => {
    expect(
      report("2026-03-04, a, 0.05, web", "2026-03-04, b, 0.1, web", "2026-03-04, c, 1.0, web").at(-1),
    ).toBe("Total 1.2 hours, 0 skipped");
  });
});
