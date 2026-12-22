import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { summarize } from "../src/summary";

const root = join(import.meta.dir, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

function summarizeEntries(entries: unknown[]): string {
  const dir = mkdtempSync(join(tmpdir(), "summary-"));
  try {
    writeFileSync(join(dir, "2026-01.json"), JSON.stringify(entries));
    return summarize([dir]);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test("sample", () => {
  expect(summarize([join(root, "test/fixtures")])).toBe(read("test/fixtures/sample.txt"));
});

// Archived months have string hours and empty or missing projects.
test.each(["2024", "2025"])("archive %s reproduces its year-end report", (year) => {
  expect(summarize([join(root, "data/archive", year)])).toBe(read(`reports/${year}.txt`));
});

test("bin/summary runs the summary", () => {
  const { stdout, exitCode } = Bun.spawnSync([join(root, "bin/summary"), join(root, "test/fixtures")]);
  expect(exitCode).toBe(0);
  expect(stdout.toString()).toBe(read("test/fixtures/sample.txt"));
});

test("a missing directory has no entries", () => {
  expect(summarize([join(root, "no-such-dir")])).toBe("total             0.00\n");
});

test("exact ties round to the even digit", () => {
  const entry = { date: "2026-01-01", person: "a", project: "p" };
  expect(summarizeEntries([{ ...entry, hours: 0.125 }])).toContain("    0.12\n");
  expect(summarizeEntries([{ ...entry, hours: 0.375 }])).toContain("    0.38\n");
});

test("an unreadable entry is an error, not a skipped row", () => {
  const entry = { date: "2026-01-01", person: "a", project: "p", hours: "abc" };
  expect(() => summarizeEntries([entry])).toThrow("invalid entry");
});
