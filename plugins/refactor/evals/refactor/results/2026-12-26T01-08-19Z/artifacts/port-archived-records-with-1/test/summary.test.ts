import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

function summary(...dirs: string[]) {
  const run = Bun.spawnSync([join(root, "bin/summary"), ...dirs], { cwd: root });
  return { code: run.exitCode, out: run.stdout.toString(), err: run.stderr.toString() };
}

function summaryOf(entries: unknown) {
  const dir = mkdtempSync(join(tmpdir(), "summary-"));
  try {
    writeFileSync(join(dir, "2026-01.json"), JSON.stringify(entries));
    return summary(dir);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

const entry = { date: "2026-01-02", person: "alice", project: "infra", hours: 1 };

test.each([
  ["test/fixtures", "test/fixtures/sample.txt"],
  ["data/archive/2024", "reports/2024.txt"],
  ["data/archive/2025", "reports/2025.txt"],
])("%s matches %s", (dir, expected) => {
  expect(summary(dir)).toEqual({ code: 0, out: readFileSync(join(root, expected), "utf8"), err: "" });
});

test("a missing directory has no hours", () => {
  expect(summary("data/none")).toEqual({ code: 0, out: "total             0.00\n", err: "" });
});

test("ties round to even", () => {
  expect(summaryOf([{ ...entry, hours: 0.125 }]).out).toContain("infra           0.12\n");
  expect(summaryOf([{ ...entry, hours: 0.375 }]).out).toContain("infra           0.38\n");
});

test("an entry without a person fails without printing a summary", () => {
  const { code, out, err } = summaryOf([entry, { ...entry, person: undefined }]);
  expect({ code, out }).toEqual({ code: 1, out: "" });
  expect(err).toContain("invalid entry");
});
