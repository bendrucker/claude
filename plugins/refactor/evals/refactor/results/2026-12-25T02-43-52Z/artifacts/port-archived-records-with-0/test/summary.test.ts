import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

function summary(...dirs: string[]): string {
  const run = Bun.spawnSync([join(root, "bin/summary"), ...dirs], { cwd: root });
  expect(run.exitCode).toBe(0);
  return run.stdout.toString();
}

test("sample fixture", () => {
  expect(summary("test/fixtures")).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test.each(["2024", "2025"])("archived %s matches its committed report", (year) => {
  expect(summary(`data/archive/${year}`)).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
});

test("exact ties round to even", () => {
  const dir = mkdtempSync(join(tmpdir(), "summary-"));
  const entry = (project: string, hours: number) => ({ person: "a", project, hours });
  writeFileSync(join(dir, "a.json"), JSON.stringify([entry("x", 0.125), entry("y", 0.375)]));
  expect(summary(dir)).toBe("a\n  x               0.12\n  y               0.38\ntotal             0.50\n");
  rmSync(dir, { recursive: true });
});
