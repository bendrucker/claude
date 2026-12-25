import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const summary = (...dirs: string[]) => Bun.spawnSync([join(root, "bin/summary"), ...dirs], { cwd: root });
const read = (path: string) => readFileSync(join(root, path), "utf8");

function summarize(records: unknown[]) {
  const dir = mkdtempSync(join(tmpdir(), "summary-"));
  try {
    writeFileSync(join(dir, "2026-01.json"), JSON.stringify(records));
    return summary(dir);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

const entry = { date: "2026-01-01", person: "alice", project: "infra", hours: 1 };

test("sample fixture", () => {
  expect(summary("test/fixtures").stdout.toString()).toBe(read("test/fixtures/sample.txt"));
});

test.each(["2024", "2025"])("archived %s matches its report", (year) => {
  expect(summary(`data/archive/${year}`).stdout.toString()).toBe(read(`reports/${year}.txt`));
});

test("exact ties round to even", () => {
  const out = summarize([
    { ...entry, person: "a", hours: 0.125 },
    { ...entry, person: "b", hours: 0.375 },
  ]).stdout.toString();
  expect(out).toBe("a\n  infra           0.12\nb\n  infra           0.38\ntotal             0.50\n");
});

test.each([{ hours: "" }, { hours: "0x10" }, { hours: undefined }, { person: undefined }])(
  "fails on a bad record: %o",
  (bad) => {
    const result = summarize([{ ...entry, ...bad }]);
    expect(result.exitCode).toBe(1);
    expect(result.stdout.toString()).toBe("");
  },
);
