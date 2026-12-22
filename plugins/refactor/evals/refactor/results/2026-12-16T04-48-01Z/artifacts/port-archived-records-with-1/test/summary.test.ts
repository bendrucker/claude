import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const run = (...args: string[]) =>
  Bun.spawnSync(["bun", join(root, "src/summary.ts"), ...args], { cwd: root }).stdout.toString();

test("sample fixture", () => {
  expect(run(join(root, "test/fixtures"))).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test("archived years reproduce their committed reports", () => {
  for (const year of ["2024", "2025"]) {
    expect(run(`data/archive/${year}`)).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
  }
});
