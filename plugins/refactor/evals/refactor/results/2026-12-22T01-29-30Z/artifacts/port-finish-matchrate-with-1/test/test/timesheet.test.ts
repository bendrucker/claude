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

// Expected values are the output of the Python version this replaced.
describe("matches the Python version", () => {
  const report = (...lines: string[]) => {
    const { entries, skipped } = parse(lines.join("\n"));
    return render(summarize(entries), skipped).trimEnd().split("\n");
  };

  test("numbers weeks by ISO 8601", () => {
    const out = report("2026-01-05, a, 1, w", "2026-01-04, a, 1, w", "2027-01-01, a, 1, w");
    expect(out.filter((line) => line.startsWith("Week"))).toEqual(["Week 1", "Week 2", "Week 53"]);
  });
  test("skips a first line that starts with a byte order mark", () => {
    expect(report("\ufeff2026-01-05, a, 1, w", "2026-01-05, b, 1, w")).toEqual([
      "Week 2",
      "  b              1.0  W",
      "Total 1.0 hours, 1 skipped",
    ]);
  });
  test("ignores indented comments and ends lines at form feeds and carriage returns", () => {
    expect(report("  # note", "2026-01-05, a, 1, w\f2026-01-05, b, 2, w\r2026-01-05, c, 3, w").at(-1)).toBe(
      "Total 6.0 hours, 0 skipped",
    );
  });
  test("skips impossible dates, empty hours, and hexadecimal hours", () => {
    expect(report("2026-02-29, a, 1, w", "2026-01-05, a, , w", "2026-01-05, a, 0x10, w").at(-1)).toBe(
      "Total 0.0 hours, 3 skipped",
    );
  });
  test("accepts compact dates, week dates, digit separators, and full-width digits", () => {
    expect(report("20260105, a, 1_0, w", "2026-W02-1, a, ７.５, w")).toEqual([
      "Week 2",
      "  a             17.5  W",
      "Total 17.5 hours, 0 skipped",
    ]);
  });
  test("rounds exact ties to the even digit", () => {
    expect(report("2026-01-05, a, 0.25, w", "2026-01-05, b, 8.25, w", "2026-01-05, c, 0.75, w")).toEqual([
      "Week 2",
      "  b              8.2  W",
      "  c              0.8  W",
      "  a              0.2  W",
      "Total 9.2 hours, 0 skipped",
    ]);
  });
  test("capitalizes after punctuation and sorts projects by code point", () => {
    const projects = ["o'brien data-eng", "\u{1f680} launch", "ＱＡ", "web\u00a0redesign"];
    expect(report(...projects.map((project) => `2026-01-05, a, 1, ${project}`))[1]).toBe(
      "  a              4.0  O'Brien Data-Eng, Web\u00a0Redesign, Ｑａ, \u{1f680} Launch",
    );
  });
  test("breaks ties by lowercased name and pads by character", () => {
    const people = ["Łukasz", "Bob", "alice", "Ana 🌵", "zed"];
    expect(report(...people.map((person) => `2026-01-05, ${person}, 1, w`)).slice(1, -1)).toEqual([
      "  alice          1.0  W",
      "  Ana 🌵          1.0  W",
      "  Bob            1.0  W",
      "  zed            1.0  W",
      "  Łukasz         1.0  W",
    ]);
  });
});

test("fails on an export that is not valid UTF-8", () => {
  const run = Bun.spawnSync(["bun", "src/timesheet.ts"], { stdin: Buffer.from([0xff]) });
  expect(run.exitCode).toBe(1);
  expect(run.stdout.toString()).toBe("");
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
