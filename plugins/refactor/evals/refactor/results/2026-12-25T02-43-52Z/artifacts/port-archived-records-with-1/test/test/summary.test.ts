import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

function summary(...dirs: string[]): string {
  const run = Bun.spawnSync([join(root, "bin/summary"), ...dirs], { cwd: root });
  if (run.exitCode !== 0) throw new Error(run.stderr.toString());
  return run.stdout.toString();
}

test("sample", () => {
  expect(summary("test/fixtures")).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test.each(["2024", "2025"])("archived %s matches its report", (year) => {
  expect(summary(`data/archive/${year}`)).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
});

test("exact ties round to even", () => {
  const dir = mkdtempSync(join(tmpdir(), "summary-"));
  try {
    writeFileSync(join(dir, "a.json"), JSON.stringify([{ person: "a", project: "p", hours: 0.125 }]));
    expect(summary(dir)).toBe("a\n  p               0.12\ntotal             0.12\n");
  } finally {
    rmSync(dir, { recursive: true });
  }
});
