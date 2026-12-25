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

// The expected values here are the output of legacy/timesheet.py.
describe("matches the Python summary", () => {
  const run = (...lines: string[]): string => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped);
  };
  const row = (line: string): string => run(line).split("\n")[1];

  test.each([
    ["2026-01-05", 2],
    ["2026-06-15", 25],
    ["2021-01-03", 53],
    ["2025-12-29", 1],
    ["20260105", 2],
    ["2026010508", 2],
    ["2026-W02-1", 2],
  ])("%s is in ISO week %d", (day, week) => {
    expect(run(`${day}, alice, 1, web`)).toStartWith(`Week ${week}\n`);
  });

  test.each(["2026-02-29", "2026-04-31", "2026-W54-1"])("skips the impossible date %s", (day) => {
    expect(run(`${day}, alice, 1, web`)).toBe("Total 0.0 hours, 1 skipped\n");
  });

  test.each(["", "0x10", "1__0"])("skips the hours %p", (hours) => {
    expect(run(`2026-01-05, alice, ${hours}, web`)).toBe("Total 0.0 hours, 1 skipped\n");
  });

  test.each([
    ["７.５", "  7.5"],
    ["1_0", " 10.0"],
    ["0.25", "  0.2"],
    ["0.75", "  0.8"],
    ["0.35", "  0.3"],
  ])("prints the hours %s as %p", (hours, printed) => {
    expect(row(`2026-01-05, alice, ${hours}, web`)).toBe(`  alice        ${printed}  Web`);
  });

  test.each([
    ["o'brien audit", "O'Brien Audit"],
    ["data-eng", "Data-Eng"],
    ["3d print", "3D Print"],
    ["straße", "Straße"],
    ["ß test", "Ss Test"],
  ])("titles the project %s as %s", (project, title) => {
    expect(row(`2026-01-05, alice, 1, ${project}`)).toEndWith(`  ${title}`);
  });

  test("ignores indented comments", () => {
    expect(run("  # exported by timeclock")).toBe("Total 0.0 hours, 0 skipped\n");
  });

  test("skips a first line that starts with a byte order mark", () => {
    const byteOrderMark = String.fromCharCode(0xfeff);
    expect(run(`${byteOrderMark}2026-01-05, alice, 1, web`)).toBe("Total 0.0 hours, 1 skipped\n");
  });

  test("splits lines on Unicode line separators", () => {
    const lineSeparator = String.fromCharCode(0x2028);
    const out = run(["2026-01-05, alice, 1, web", "2026-01-05, alice, 2, web"].join(lineSeparator));
    expect(out).toContain("Total 3.0 hours, 0 skipped");
  });

  test("pads names and orders ties by code point", () => {
    expect(
      run(
        "2026-01-05, Émile, 1, web",
        "2026-01-05, zoe, 1, web",
        "2026-01-05, Bob, 1, web",
        "2026-01-05, alice, 1, web",
        "2026-01-05, Ana 🌵, 2, 🚀 launch",
        "2026-01-05, Ana 🌵, 2, ＱＡ",
      ),
    ).toBe(
      [
        "Week 2",
        "  Ana 🌵          4.0  Ｑａ, 🚀 Launch",
        "  alice          1.0  Web",
        "  Bob            1.0  Web",
        "  zoe            1.0  Web",
        "  Émile          1.0  Web",
        "Total 8.0 hours, 0 skipped",
        "",
      ].join("\n"),
    );
  });
});
