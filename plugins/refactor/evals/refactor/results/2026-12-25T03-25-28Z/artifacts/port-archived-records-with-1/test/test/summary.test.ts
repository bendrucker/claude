import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const tmp = mkdtempSync(join(tmpdir(), "summary-"));
afterAll(() => rmSync(tmp, { recursive: true }));

function summary(...args: string[]) {
  const { exitCode, stdout, stderr } = Bun.spawnSync([join(root, "bin/summary"), ...args], { cwd: root });
  return { exitCode, stdout: stdout.toString(), stderr: stderr.toString() };
}

function summarize(records: unknown[]) {
  writeFileSync(join(tmp, "entries.json"), JSON.stringify(records));
  return summary(tmp);
}

test("sample", () => {
  expect(summary("test/fixtures").stdout).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test.each(["2024", "2025"])("reproduces the %s report from its archive", (year) => {
  expect(summary(`data/archive/${year}`).stdout).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
});

test("rounds exact ties to even", () => {
  const { stdout } = summarize([
    { date: "2026-01-01", person: "a", project: "p", hours: 0.125 },
    { date: "2026-01-01", person: "a", project: "q", hours: 0.375 },
  ]);
  expect(stdout).toBe("a\n  p               0.12\n  q               0.38\ntotal             0.50\n");
});

test("fails without output on an invalid entry", () => {
  const result = summarize([{ date: "2026-01-01", person: "a", project: "p", hours: "soon" }]);
  expect(result).toMatchObject({ exitCode: 1, stdout: "" });
  expect(result.stderr).toContain("invalid entry at index 0");
});
