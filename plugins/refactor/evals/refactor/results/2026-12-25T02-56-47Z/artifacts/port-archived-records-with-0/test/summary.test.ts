import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

// Archived months hold string hours and missing projects, which the sample does not.
test.each([
  ["test/fixtures", "test/fixtures/sample.txt"],
  ["data/archive/2024", "reports/2024.txt"],
  ["data/archive/2025", "reports/2025.txt"],
])("bin/summary %s matches %s", (dir, expected) => {
  const { exitCode, stdout } = Bun.spawnSync([join(root, "bin/summary"), join(root, dir)]);
  expect(exitCode).toBe(0);
  expect(stdout.toString()).toBe(readFileSync(join(root, expected), "utf8"));
});
