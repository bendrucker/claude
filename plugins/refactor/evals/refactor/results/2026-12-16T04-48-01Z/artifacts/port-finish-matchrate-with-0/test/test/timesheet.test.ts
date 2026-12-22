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

// Behaviours legacy/timesheet.py has that the first port missed; see docs/timesheet-port-ledger.md.
describe("parity with legacy/timesheet.py", () => {
  const run = (text: string) => {
    const { entries, skipped } = parse(text);
    return render(summarize(entries), skipped);
  };

  test("numbers weeks by ISO calendar", () => {
    expect(run("2026-03-30, a, 1, x\n")).toStartWith("Week 14\n");
    expect(run("2027-01-01, a, 1, x\n")).toStartWith("Week 53\n");
    expect(run("2026-12-28, a, 1, x\n")).toStartWith("Week 53\n");
  });
  test("treats indented # lines as comments", () => {
    expect(parse("  # note, a, 1, x\n").skipped).toBe(0);
  });
  test("accepts every date form date.fromisoformat does", () => {
    for (const day of ["2026-01-05", "20260105", "2026-W02", "2026-W02-1", "2026W021"]) {
      expect(parse(`${day}, a, 1, x\n`).entries).toHaveLength(1);
    }
    const bom = String.fromCharCode(0xfeff);
    for (const day of ["2026-02-29", "2025-W53", "0000-01-01", "2026-1-5", `${bom}2026-01-05`]) {
      expect(parse(`${day}, a, 1, x\n`).skipped).toBe(1);
    }
  });
  test("reads hours like float()", () => {
    expect(parse("2026-01-05, a, 1_000, x\n").entries[0].hours).toBe(1000);
    expect(parse("2026-01-05, a, , x\n").skipped).toBe(1);
    expect(parse("2026-01-05, a, 0x10, x\n").skipped).toBe(1);
  });
  test("title-cases projects like str.title()", () => {
    expect(run("2026-01-05, a, 1, data-ops\n2026-01-05, a, 1, o'brien\n2026-01-05, a, 1, x1 build\n")).toContain(
      "Data-Ops, O'Brien, X1 Build",
    );
  });
  test("rounds exact halves to even", () => {
    expect(run("2026-01-05, a, 0.25, x\n")).toContain("    0.2  X");
    expect(run("2026-01-05, a, 0.75, x\n")).toContain("    0.8  X");
  });
  test("keeps input order for people whose names differ only in case", () => {
    const out = run("2026-01-05, bob, 1, x\n2026-01-05, Bob, 1, x\n2026-01-05, alice, 1, x\n");
    expect(out.split("\n").slice(1, 4).map((l) => l.trim().split(" ")[0])).toEqual(["alice", "bob", "Bob"]);
  });
});
