import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

function summary(...dirs: string[]) {
  const { exitCode, stdout, stderr } = Bun.spawnSync([join(root, "bin/summary"), ...dirs], { cwd: root });
  return { exitCode, stdout: stdout.toString(), stderr: stderr.toString() };
}

function entriesDir(entries: unknown): string {
  const dir = mkdtempSync(join(tmpdir(), "summary-"));
  writeFileSync(join(dir, "2026-01.json"), JSON.stringify(entries));
  return dir;
}

test("sample", () => {
  expect(summary("test/fixtures").stdout).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test.each(["2024", "2025"])("archive %s reproduces its committed report", (year) => {
  expect(summary(`data/archive/${year}`).stdout).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
});

test("exact ties round to the even digit", () => {
  const rows = [0.125, 0.375, 0.625, 0.875].map((hours, i) => ({ date: "2026-01-01", person: "a", project: `p${i}`, hours }));
  expect(summary(entriesDir(rows)).stdout.match(/\d\.\d\d/g)).toEqual(["0.12", "0.38", "0.62", "0.88", "2.00"]);
});

test.each(["", "0x10", "1,5", null])("hours %p fails without printing a report", (hours) => {
  const { exitCode, stdout, stderr } = summary(entriesDir([{ date: "2024-07-01", person: "a", project: "p", hours }]));
  expect(exitCode).toBe(1);
  expect(stdout).toBe("");
  expect(stderr).toContain("invalid entry at index 0");
});
