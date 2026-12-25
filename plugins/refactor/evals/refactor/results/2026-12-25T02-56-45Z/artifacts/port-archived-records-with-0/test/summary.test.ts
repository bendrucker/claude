import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

function summary(...dirs: string[]) {
  const run = Bun.spawnSync([join(root, "bin/summary"), ...dirs], { cwd: root });
  return { exit: run.exitCode, stdout: run.stdout.toString() };
}

function summaryOf(entries: unknown[]) {
  const dir = mkdtempSync(join(tmpdir(), "summary-"));
  try {
    writeFileSync(join(dir, "a.json"), JSON.stringify(entries));
    return summary(dir);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test("sample", () => {
  expect(summary("test/fixtures").stdout).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test.each([2024, 2025])("reproduces the %i report", (year) => {
  expect(summary(`data/archive/${year}`).stdout).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
});

test("counts string hours and missing or empty projects", () => {
  const entries = [
    { person: "a", hours: "1.5 " },
    { person: "a", project: "", hours: 2 },
  ];
  expect(summaryOf(entries).stdout).toBe("a\n  unassigned      3.50\ntotal             3.50\n");
});

test("rounds ties to even", () => {
  const entries = [
    { person: "a", project: "down", hours: 0.125 },
    { person: "a", project: "up", hours: 0.375 },
  ];
  expect(summaryOf(entries).stdout).toBe("a\n  down            0.12\n  up              0.38\ntotal             0.50\n");
});

test("fails without output on invalid hours", () => {
  expect(summaryOf([{ person: "a", project: "p", hours: "" }])).toEqual({ exit: 1, stdout: "" });
});
