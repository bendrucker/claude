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

// Expected values below are the output of the Python version this replaced.
describe("matches the Python version", () => {
  const report = (...lines: string[]) => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped).trimEnd().split("\n");
  };
  const names = (...lines: string[]) =>
    report(...lines)
      .filter((line) => line.startsWith("  "))
      .map((line) => line.trim().split(/ {2,}/)[0]);
  const project = (name: string) => report(`2026-01-05,a,1,${name}`)[1].slice(22);

  test.each([
    ["2026-01-05", 2],
    ["2026-03-30", 14],
    ["2025-12-29", 1],
    ["2027-01-03", 53],
    ["20260105", 2],
    ["2026-W53-5", 53],
  ])("puts %s in ISO week %i", (day, week) => {
    expect(report(`${day},a,1,web`)[0]).toBe(`Week ${week}`);
  });

  test.each(["2026-02-29", "2026-04-31", "2025-W53-1", "2026-1-5", "2026-01-05T00:00", ""])("skips the date %p", (day) => {
    expect(report(`${day},a,1,web`)).toEqual(["Total 0.0 hours, 1 skipped"]);
  });

  test.each([
    ["７.５", "7.5"],
    ["1_0", "10.0"],
    ["1e1", "10.0"],
    ["0.25", "0.2"],
    ["8.25", "8.2"],
    ["0.75", "0.8"],
    ["-0.25", "-0.2"],
    ["1e21", "1000000000000000000000.0"],
    ["nan", "nan"],
    ["inf", "inf"],
  ])("reads and prints %p hours as %s", (hours, printed) => {
    expect(report(`2026-01-05,a,${hours},web`).at(-1)).toBe(`Total ${printed} hours, 0 skipped`);
  });

  test.each(["", "0x10", "1__0", "1_"])("skips %p hours", (hours) => {
    expect(report(`2026-01-05,a,${hours},web`)).toEqual(["Total 0.0 hours, 1 skipped"]);
  });

  test.each([
    ["data-eng", "Data-Eng"],
    ["o'brien audit", "O'Brien Audit"],
    ["3d", "3D"],
    ["\u{df}a", "Ssa"],
    ["\u{fb01}ne", "Fine"],
    ["\u{39f}\u{394}\u{39f}\u{3a3}", "\u{39f}\u{3b4}\u{3bf}\u{3c2}"], // final sigma
    ["a\u{130}", "Ai\u{307}"],
    ["\u{1c6}", "\u{1c5}"],
    ["\u{10d0}", "\u{10d0}"],
    ["\u{1fb3}", "\u{1fbc}"],
    ["\u{1fb7}", "\u{391}\u{342}\u{345}"],
  ])("title-cases %p as %p", (name, titled) => {
    expect(project(name)).toBe(titled);
  });

  test("breaks ties by lowercased name in code point order", () => {
    const people = ["\u{1f680}x", "\u{ff21}da", "\u{c9}mile", "zoe", "Bob", "alice"];
    expect(names(...people.map((person) => `2026-01-05,${person},1,web`))).toEqual([...people].reverse());
  });

  test("sorts projects in code point order", () => {
    const line = report("2026-01-05,a,1,\u{1f680} launch", "2026-01-05,a,1,\u{ff31}\u{ff21}")[1];
    expect(line).toEndWith("\u{ff31}\u{ff41}, \u{1f680} Launch");
  });

  test("pads names by code point", () => {
    expect(report("2026-01-05,Ana \u{1f335},2,web")[1]).toBe("  Ana \u{1f335}          2.0  Web");
  });

  test("adds the total in printed order", () => {
    // Adding these in input order gives 1.1.
    expect(report("2026-01-05,a,0.05,w", "2026-01-05,b,0.1,w", "2026-01-05,c,1,w").at(-1)).toBe("Total 1.2 hours, 0 skipped");
  });

  test.each(["\r\n", "\r", "\v", "\f", "\x1c", "\x85", "\u{2028}"])("splits lines on %p", (separator) => {
    expect(names(`2026-01-05,a,2,web${separator}2026-01-05,b,1,web`)).toEqual(["a", "b"]);
  });

  test("skips an indented comment without counting it", () => {
    expect(report("  # exported")).toEqual(["Total 0.0 hours, 0 skipped"]);
  });

  test("counts a first line with a byte order mark as skipped", () => {
    expect(report("\u{feff}2026-01-05,a,1,web")).toEqual(["Total 0.0 hours, 1 skipped"]);
    expect(report("\u{feff}# exported")).toEqual(["Total 0.0 hours, 1 skipped"]);
  });

  test("fails without output on invalid UTF-8", () => {
    const run = Bun.spawnSync(["bun", "src/timesheet.ts"], { stdin: Buffer.from("2026-01-05,al\xffice,6,web\n", "latin1") });
    expect(run.exitCode).toBe(1);
    expect(run.stdout.toString()).toBe("");
  });
});
