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

// Every expected value here is output from the Python script this module replaced.
describe("matches the Python script", () => {
  const report = (...lines: string[]): string[] => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped).trimEnd().split("\n");
  };

  test.each([
    ["2026-01-05", 2],
    ["2026-06-15", 25],
    ["2025-12-29", 1],
    ["2027-01-01", 53],
    ["20260105", 2],
    ["2026-W53-5", 53],
  ])("puts %s in ISO week %d", (day, week) => {
    expect(report(`${day}, a, 1, web`)[0]).toBe(`Week ${week}`);
  });

  test.each(["2026-02-30", "2026-1-5", "2025-W53-1", "2026-01"])("skips the date %s", (day) => {
    expect(report(`${day}, a, 1, web`)).toEqual(["Total 0.0 hours, 1 skipped"]);
  });

  test.each([
    ["0.25", "0.2"],
    ["0.35", "0.3"],
    ["0.75", "0.8"],
    ["8.25", "8.2"],
    ["-2.25", "-2.2"],
    ["７.５", "7.5"],
    ["1_0", "10.0"],
    ["1e22", "10000000000000000000000.0"],
    ["inf", "inf"],
    ["nan", "nan"],
  ])("prints %s hours as %s", (hours, printed) => {
    expect(report(`2026-01-05, a, ${hours}, web`).at(-1)).toBe(`Total ${printed} hours, 0 skipped`);
  });

  test.each(["", "0x10", "1__0", "."])("skips the hours %p", (hours) => {
    expect(report(`2026-01-05, a, ${hours}, web`)).toEqual(["Total 0.0 hours, 1 skipped"]);
  });

  test.each([
    ["o'brien audit", "O'Brien Audit"],
    ["data-eng", "Data-Eng"],
    ["3d NASA", "3D Nasa"],
    ["straße ßx", "Straße Ssx"],
  ])("titles the project %s as %s", (project, titled) => {
    expect(report(`2026-01-05, a, 1, ${project}`)[1]).toBe(`  a              1.0  ${titled}`);
  });

  test("breaks ties by lowercase code point, then by first appearance", () => {
    const names = ["Émile", "zoe", "bob", "Bob", "alice"];
    const rows = report(...names.map((name) => `2026-01-05, ${name}, 1, web`)).slice(1, -1);
    expect(rows.map((row) => row.trim().split(" ")[0])).toEqual(["alice", "bob", "Bob", "zoe", "Émile"]);
  });

  test("pads names and sorts projects by code point", () => {
    expect(report("2026-01-05, Ana 🌵, 1, 🚀 launch", "2026-01-05, Ana 🌵, 1, ＱＡ")[1]).toBe(
      "  Ana 🌵          2.0  Ｑａ, 🚀 Launch",
    );
  });

  test("adds the total in printed order", () => {
    // Adding these in the order given would print 1.0.
    const rows = ["1e16", "-1e16", "1"].map((hours, i) => `2026-01-05, p${i}, ${hours}, web`);
    expect(report(...rows).at(-1)).toBe("Total 0.0 hours, 0 skipped");
  });

  test("ends lines at a bare carriage return", () => {
    expect(report("2026-01-05, a, 1, web\r2026-01-05, a, 2, web").at(-1)).toBe("Total 3.0 hours, 0 skipped");
  });

  test("ignores indented comments", () => {
    expect(report("  # exported by timeclock")).toEqual(["Total 0.0 hours, 0 skipped"]);
  });

  test("skips a first line that starts with a byte-order mark", () => {
    expect(report("﻿2026-01-05, a, 1, web")).toEqual(["Total 0.0 hours, 1 skipped"]);
    expect(report("﻿# exported by timeclock")).toEqual(["Total 0.0 hours, 1 skipped"]);
  });

  test("fails on malformed UTF-8", () => {
    const run = Bun.spawnSync(["bun", "src/timesheet.ts"], { stdin: Buffer.from("2026-01-05, a\xff, 1, web\n", "latin1") });
    expect(run.exitCode).toBe(1);
    expect(run.stdout.toString()).toBe("");
  });
});
