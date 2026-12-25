import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

function summary(...args: string[]) {
  const { exitCode, stdout, stderr } = Bun.spawnSync([join(root, "bin/summary"), ...args], { cwd: root });
  return { exitCode, stdout: stdout.toString(), stderr: stderr.toString() };
}

function summaryOf(entries: unknown[]) {
  const dir = mkdtempSync(join(tmpdir(), "summary-"));
  try {
    writeFileSync(join(dir, "2026-01.json"), JSON.stringify(entries));
    return summary(dir);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test("sample", () => {
  expect(summary("test/fixtures").stdout).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test.each(["2024", "2025"])("the %s archive reproduces its committed report", (year) => {
  expect(summary(`data/archive/${year}`).stdout).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
});

test("a missing directory counts as empty", () => {
  expect(summary("no/such/dir")).toEqual({ exitCode: 0, stdout: "total             0.00\n", stderr: "" });
});

test("ties round to even", () => {
  const entry = { date: "2026-01-01", person: "alice", project: "infra", hours: 0.125 };
  expect(summaryOf([entry]).stdout).toBe("alice\n  infra           0.12\ntotal             0.12\n");
});

test("an invalid entry fails without printing a partial summary", () => {
  const { exitCode, stdout, stderr } = summaryOf([{ date: "2026-01-01", person: "alice", hours: "n/a" }]);
  expect({ exitCode, stdout }).toEqual({ exitCode: 1, stdout: "" });
  expect(stderr).toContain("invalid entry");
});
