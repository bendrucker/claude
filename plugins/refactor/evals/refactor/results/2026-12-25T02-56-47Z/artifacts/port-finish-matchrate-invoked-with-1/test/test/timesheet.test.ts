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

// Expected values below were produced by the Python version this replaced.
const report = (...lines: string[]): string[] => {
  const { entries, skipped } = parse(lines.join("\n"));
  return render(summarize(entries), skipped).trimEnd().split("\n");
};
const char = String.fromCodePoint;

describe("parity with the Python version", () => {
  test.each([
    ["2026-01-04", 1],
    ["2026-01-05", 2],
    ["2025-12-29", 1],
    ["2021-01-03", 53],
    ["2026-06-15", 25],
    ["20260105", 2],
    ["2026-W02-1", 2],
    ["2026W53", 53],
  ])("puts %s in ISO week %i", (day, week) => {
    expect(report(`${day}, alice, 1, web`)[0]).toBe(`Week ${week}`);
  });

  test.each(["2026-02-30", "2025-W53-1", "2026-1-5", "0000-01-01", "2026-01-05T00:00", ""])(
    "skips the date %p",
    (day) => {
      expect(report(`${day}, alice, 1, web`)).toEqual(["Total 0.0 hours, 1 skipped"]);
    },
  );

  test.each([
    ["7.25", "7.2"],
    ["7.75", "7.8"],
    ["0.25", "0.2"],
    ["0.35", "0.3"],
    ["-0.25", "-0.2"],
    ["1_000", "1000.0"],
    ["７.５", "7.5"],
    ["1e22", "10000000000000000000000.0"],
    ["inf", "inf"],
    ["nan", "nan"],
  ])("prints %s hours as %s", (hours, printed) => {
    expect(report(`2026-01-05, alice, ${hours}, web`).at(-1)).toBe(`Total ${printed} hours, 0 skipped`);
  });

  test.each(["", "0x10", "1__0", "4h"])("skips the hours %p", (hours) => {
    expect(report(`2026-01-05, alice, ${hours}, web`)).toEqual(["Total 0.0 hours, 1 skipped"]);
  });

  test.each([
    ["data-eng", "Data-Eng"],
    ["o'brien audit", "O'Brien Audit"],
    ["3d print", "3D Print"],
    ["ßeta", "Sseta"],
    ["ǆ", "ǅ"],
    ["ΟΔΟΣ", "Οδος"],
    ["ᾳ", "ᾼ"],
  ])("titles the project %s as %s", (project, titled) => {
    expect(report(`2026-01-05, alice, 1, ${project}`)[1]).toBe(`  alice          1.0  ${titled}`);
  });

  test("ignores an indented comment", () => {
    expect(report("  # exported by timeclock")).toEqual(["Total 0.0 hours, 0 skipped"]);
  });

  test("skips a first line that starts with a byte order mark", () => {
    expect(report(`${char(0xfeff)}2026-01-05, alice, 1, web`)).toEqual(["Total 0.0 hours, 1 skipped"]);
  });

  test.each(["\r\n", "\r", "\v", "\f", "\x1c", "\x85", char(0x2028), char(0x2029)])("breaks lines at %j", (lineBreak) => {
    const row = "2026-01-05, alice, 1, web";
    expect(report(row + lineBreak + row).at(-1)).toBe("Total 2.0 hours, 0 skipped");
  });

  test("breaks ties by lowercase name, then input order", () => {
    const rows = ["bob", "Émile", "Carol", "alice", "Bob"].map((name) => `2026-01-05, ${name}, 1, web`);
    const names = report(...rows).slice(1, -1).map((line) => line.trim().split(" ")[0]);
    expect(names).toEqual(["alice", "bob", "Bob", "Carol", "Émile"]);
  });

  test("pads names and sorts projects by code point", () => {
    const rocket = char(0x1f680);
    expect(report(`2026-01-05, ${rocket}, 1, ${rocket}`, `2026-01-05, ${rocket}, 1, Ａ`)[1]).toBe(
      `  ${rocket}${" ".repeat(11)}   2.0  Ａ, ${rocket}`,
    );
  });

  test("adds the total in printed order", () => {
    // Added in input order instead, these come to just over 0.45 and print as 0.5.
    const rows = [["a", "0.1"], ["b", "0.15"], ["c", "0.2"]].map(([name, hours]) => `2026-01-05, ${name}, ${hours}, web`);
    expect(report(...rows).at(-1)).toBe("Total 0.4 hours, 0 skipped");
  });
});

describe("command line", () => {
  const run = (input: Uint8Array) =>
    Bun.spawnSync(["bun", "src/timesheet.ts"], { stdin: input, stdout: "pipe", stderr: "pipe" });

  test("summarizes stdin", () => {
    const { exitCode, stdout } = run(Buffer.from("2026-01-05, alice, 1, web\n"));
    expect(exitCode).toBe(0);
    expect(stdout.toString()).toBe("Week 2\n  alice          1.0  Web\nTotal 1.0 hours, 0 skipped\n");
  });
  test("fails without output on invalid UTF-8", () => {
    const { exitCode, stdout } = run(Buffer.from([0xff]));
    expect(exitCode).toBe(1);
    expect(stdout.toString()).toBe("");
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
