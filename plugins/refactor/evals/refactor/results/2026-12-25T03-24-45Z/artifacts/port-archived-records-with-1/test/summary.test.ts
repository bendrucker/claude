import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

test("bin/summary matches the sample report", () => {
  const run = Bun.spawnSync([join(root, "bin/summary"), join(root, "test/fixtures")]);
  expect(run.exitCode).toBe(0);
  expect(run.stdout.toString()).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});
