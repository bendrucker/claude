import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

function summary(...dirs: string[]) {
  const { exitCode, stdout, stderr } = Bun.spawnSync([join(root, "bin/summary"), ...dirs], { cwd: root });
  return { exitCode, stdout: stdout.toString(), stderr: stderr.toString() };
}

function summaryOf(entries: object[]) {
  const dir = mkdtempSync(join(tmpdir(), "summary-"));
  try {
    writeFileSync(join(dir, "2026-01.json"), JSON.stringify(entries));
    return summary(dir);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

const entry = { date: "2026-01-01", person: "alice", project: "billing", hours: 1 };

test("sample fixtures", () => {
  expect(summary("test/fixtures").stdout).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test.each(["2024", "2025"])("archived %s still matches its report", (year) => {
  expect(summary(`data/archive/${year}`).stdout).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
});

test("accepts archived record shapes", () => {
  const { project: _, ...noProject } = entry;
  const { stdout } = summaryOf([{ ...entry, project: "", hours: "1.5 " }, noProject]);
  expect(stdout).toBe("alice\n  unassigned      2.50\ntotal             2.50\n");
});

test("rounds ties to even", () => {
  expect(summaryOf([{ ...entry, hours: 0.125 }]).stdout).toContain("    0.12\n");
  expect(summaryOf([{ ...entry, hours: 0.375 }]).stdout).toContain("    0.38\n");
});

test("fails on an invalid entry without printing totals", () => {
  const result = summaryOf([entry, { ...entry, hours: 0 }]);
  expect(result.exitCode).toBe(1);
  expect(result.stdout).toBe("");
  expect(result.stderr).toContain("invalid entry at index 1");
});
