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

// Every expected value below is the output of the Python version this module replaced.
describe("matches the Python version", () => {
  const report = (...lines: string[]): string[] => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped).trimEnd().split("\n");
  };

  test.each([
    ["2026-01-05", "Week 2"],
    ["2026-03-30", "Week 14"],
    ["2026-12-31", "Week 53"],
    ["2027-01-03", "Week 53"],
    ["2024-12-30", "Week 1"],
    ["20260105", "Week 2"],
    ["2026-W02-1", "Week 2"],
  ])("puts %s in ISO %s", (day, week) => {
    expect(report(`${day}, alice, 1, web`)[0]).toBe(week);
  });

  test.each(["2026-02-30", "2026-1-5", "2025-W53-1", "0000-01-01"])("skips the date %s", (day) => {
    expect(report(`${day}, alice, 1, web`)).toEqual(["Total 0.0 hours, 1 skipped"]);
  });

  test.each(["", "0x10", "1__0"])("skips the hours %p", (hours) => {
    expect(report(`2026-01-05, alice, ${hours}, web`)).toEqual(["Total 0.0 hours, 1 skipped"]);
  });

  test.each([
    ["8.25", "8.2"],
    ["3.75", "3.8"],
    ["0.35", "0.3"],
    ["1.05", "1.1"],
    ["-0.25", "-0.2"],
    ["1_0.5", "10.5"],
    ["\u{FF17}.5", "7.5"],
  ])("prints %s hours as %s", (hours, printed) => {
    expect(report(`2026-01-05, alice, ${hours}, web`).at(-1)).toBe(`Total ${printed} hours, 0 skipped`);
  });

  test.each(["\r", "\f", "\u{2028}", "\u{85}"])("ends a line at %p", (separator) => {
    const { entries } = parse(["2026-01-05, alice, 1, web", "2026-01-05, bob, 1, web"].join(separator));
    expect(entries.map((entry) => entry.project)).toEqual(["web", "web"]);
  });

  test("skips an indented comment without counting it", () => {
    expect(report("  # exported by timeclock")).toEqual(["Total 0.0 hours, 0 skipped"]);
  });

  test("counts a first line with a byte order mark as skipped", () => {
    expect(report("\u{FEFF}2026-01-05, alice, 1, web")).toEqual(["Total 0.0 hours, 1 skipped"]);
  });

  test.each([
    ["data-eng", "Data-Eng"],
    ["o'brien audit", "O'Brien Audit"],
    ["3d print", "3D Print"],
  ])("titles %s as %s", (project, title) => {
    expect(report(`2026-01-05, alice, 1, ${project}`)[1]).toBe(`  alice          1.0  ${title}`);
  });

  test("orders tied people by lowercase code point, keeping input order for case variants", () => {
    const names = ["\u{C9}mile", "bob", "Bob", "zoe", "Ana"];
    const lines = report(...names.map((name) => `2026-01-05, ${name}, 1, web`));
    expect(lines.slice(1, -1).map((line) => line.trim().split(" ")[0])).toEqual(["Ana", "bob", "Bob", "zoe", "\u{C9}mile"]);
  });

  test("orders projects and pads names by code point", () => {
    expect(report("2026-01-05, Ana \u{1F335}, 1, \u{1F680} launch", "2026-01-05, Ana \u{1F335}, 1, \u{FF31}\u{FF21}")[1]).toBe(
      "  Ana \u{1F335}          2.0  \u{FF31}\u{FF41}, \u{1F680} Launch",
    );
  });
});
