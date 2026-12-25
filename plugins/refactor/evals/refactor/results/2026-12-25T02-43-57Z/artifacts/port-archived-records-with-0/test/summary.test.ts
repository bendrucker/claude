import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "summary-"));
});
afterEach(() => rmSync(dir, { recursive: true }));

function summary(...args: string[]) {
  const { exitCode, stdout, stderr } = Bun.spawnSync([join(root, "bin/summary"), ...args], { cwd: root });
  return { exitCode, stdout: stdout.toString(), stderr: stderr.toString() };
}

function summarizeEntries(...entries: object[]) {
  writeFileSync(join(dir, "2026-01.json"), JSON.stringify(entries.map((e) => ({ date: "2026-01-01", ...e }))));
  return summary(dir);
}

test("sample fixture", () => {
  expect(summary("test/fixtures").stdout).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test.each(["2024", "2025"])("archive %s reproduces its report", (year) => {
  expect(summary(`data/archive/${year}`).stdout).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
});

test("missing directory totals zero", () => {
  expect(summary(join(dir, "none"))).toEqual({ exitCode: 0, stdout: "total             0.00\n", stderr: "" });
});

test("ties round to even", () => {
  const { stdout } = summarizeEntries(
    { person: "a", project: "x", hours: 0.125 },
    { person: "a", project: "y", hours: 0.375 },
  );
  expect(stdout).toBe("a\n  x               0.12\n  y               0.38\ntotal             0.50\n");
});

test("names sort and pad by code point", () => {
  const { stdout } = summarizeEntries(
    { person: "a", project: "\u{1F600}", hours: 1 },
    { person: "a", project: "～", hours: 1 },
  );
  expect(stdout).toBe(`a\n  ～${" ".repeat(15)}1.00\n  \u{1F600}${" ".repeat(15)}1.00\ntotal             2.00\n`);
});

test("an invalid entry fails without printing a partial summary", () => {
  const { exitCode, stdout, stderr } = summarizeEntries({ person: "a", project: "x", hours: "lots" });
  expect(exitCode).toBe(1);
  expect(stdout).toBe("");
  expect(stderr).toContain("2026-01.json: invalid entry");
});
