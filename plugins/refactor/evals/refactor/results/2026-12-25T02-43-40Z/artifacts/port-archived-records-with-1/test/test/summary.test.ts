import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const scratch = mkdtempSync(join(tmpdir(), "summary-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function summary(...dirs: string[]) {
  const run = Bun.spawnSync([join(root, "bin/summary"), ...dirs], { cwd: root });
  return { code: run.exitCode, out: run.stdout.toString(), err: run.stderr.toString() };
}

function entriesDir(records: object[]) {
  const dir = mkdtempSync(join(scratch, "case-"));
  writeFileSync(join(dir, "2026-01.json"), JSON.stringify(records));
  return dir;
}

const entry = { date: "2026-01-01", person: "alice", project: "infra", hours: 1 };

test("sample", () => {
  expect(summary("test/fixtures").out).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test.each(["2024", "2025"])("reproduces the %s report", (year) => {
  expect(summary(`data/archive/${year}`).out).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
});

test("archive forms: string hours, empty or missing project", () => {
  const { project, ...bare } = entry;
  const dir = entriesDir([{ ...entry, project: "", hours: "1.5 " }, { ...bare, hours: "2" }]);
  expect(summary(dir).out).toBe("alice\n  unassigned      3.50\ntotal             3.50\n");
});

test("rounds ties to even", () => {
  const dir = entriesDir([{ ...entry, hours: 1.125 }, { ...entry, project: "search", hours: 1.375 }]);
  expect(summary(dir).out).toBe("alice\n  infra           1.12\n  search          1.38\ntotal             2.50\n");
});

test("a missing directory counts as empty", () => {
  expect(summary(join(scratch, "absent"))).toEqual({ code: 0, out: "total             0.00\n", err: "" });
});

test.each(["", "0x10", "abc", null])("fails on hours %p without printing totals", (hours) => {
  const run = summary(entriesDir([{ ...entry, hours }]));
  expect(run.code).toBe(1);
  expect(run.out).toBe("");
  expect(run.err).toContain("invalid entry at");
});
