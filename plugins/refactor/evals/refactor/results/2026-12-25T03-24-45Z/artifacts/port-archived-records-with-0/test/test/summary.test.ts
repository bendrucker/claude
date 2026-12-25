import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

function summary(...args: string[]) {
  const run = Bun.spawnSync([join(root, "bin/summary"), ...args], { cwd: root });
  return { code: run.exitCode, stdout: run.stdout.toString() };
}

function summarize(entries: object[]) {
  const dir = mkdtempSync(join(tmpdir(), "summary-"));
  try {
    writeFileSync(join(dir, "2026-01.json"), JSON.stringify(entries));
    return summary(dir);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

const read = (path: string) => readFileSync(join(root, path), "utf8");
const entry = { date: "2026-01-01", person: "a", project: "p" };

test("sample", () => {
  expect(summary("test/fixtures")).toEqual({ code: 0, stdout: read("test/fixtures/sample.txt") });
});

test.each(["2024", "2025"])("reproduces the %s report from the archive", (year) => {
  expect(summary(`data/archive/${year}`)).toEqual({ code: 0, stdout: read(`reports/${year}.txt`) });
});

test("rounds exact ties to even", () => {
  expect(summarize([{ ...entry, hours: 0.125 }]).stdout).toContain("0.12");
  expect(summarize([{ ...entry, hours: 0.375 }]).stdout).toContain("0.38");
});

test("a missing directory totals zero", () => {
  expect(summary("data/nope")).toEqual({ code: 0, stdout: "total             0.00\n" });
});

test.each([0, -1, "two", null])("fails without output on hours %p", (hours) => {
  expect(summarize([{ ...entry, hours }])).toEqual({ code: 1, stdout: "" });
});
