import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

function summary(...dirs: string[]): string {
  const run = Bun.spawnSync([join(root, "bin/summary"), ...dirs], { cwd: root });
  expect(run.exitCode).toBe(0);
  return run.stdout.toString();
}

test("sample", () => {
  expect(summary("test/fixtures")).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

// The stored reports cover string hours and blank or missing projects.
test.each(["2024", "2025"])("reproduces the %s report", (year) => {
  expect(summary(`data/archive/${year}`)).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
});
