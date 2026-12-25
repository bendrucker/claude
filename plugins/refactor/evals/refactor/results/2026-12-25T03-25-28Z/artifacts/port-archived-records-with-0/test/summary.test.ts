import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

function summary(...dirs: string[]) {
  const run = Bun.spawnSync([join(root, "bin/summary"), ...dirs], { cwd: root });
  return { code: run.exitCode, out: run.stdout.toString(), err: run.stderr.toString() };
}

function dirWith(entries: unknown[]): string {
  const dir = mkdtempSync(join(tmpdir(), "summary-"));
  writeFileSync(join(dir, "2026-01.json"), JSON.stringify(entries));
  return dir;
}

const base = { date: "2026-01-02", person: "alice", project: "infra", hours: 1 };

test("sample", () => {
  expect(summary("test/fixtures").out).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test.each(["2024", "2025"])("archived records reproduce the %s report", (year) => {
  expect(summary(`data/archive/${year}`).out).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
});

test("a missing directory is empty", () => {
  expect(summary("no/such/dir")).toEqual({ code: 0, out: "total             0.00\n", err: "" });
});

test("ties round to even and names pad by code point", () => {
  const dir = dirWith([{ ...base, hours: 0.125 }, { ...base, project: "🚀", hours: 0.375 }]);
  expect(summary(dir).out).toBe("alice\n  infra           0.12\n  🚀               0.38\ntotal             0.50\n");
});

test("an invalid entry fails without printing a partial summary", () => {
  const run = summary(dirWith([base, { ...base, hours: "abc" }]));
  expect(run.code).toBe(1);
  expect(run.out).toBe("");
  expect(run.err).toContain("invalid entry");
});
