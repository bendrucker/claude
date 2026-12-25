import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { summarize } from "../src/summary";

const root = join(import.meta.dir, "..");

function dirWith(entries: unknown[]): string {
  const dir = mkdtempSync(join(tmpdir(), "summary-"));
  writeFileSync(join(dir, "2026-01.json"), JSON.stringify(entries));
  return dir;
}

const entry = { date: "2026-01-05", person: "alice", project: "billing", hours: 1 };

test("sample fixture", () => {
  expect(summarize([join(root, "test/fixtures")])).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test.each(["2024", "2025"])("archived year %s matches its committed report", (year) => {
  expect(summarize([join(root, "data/archive", year)])).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
});

test("a missing directory is empty", () => {
  expect(summarize([join(root, "no-such-dir")])).toBe("total             0.00\n");
});

test("exact ties round to the even digit", () => {
  const dir = dirWith([
    { ...entry, project: "a", hours: 0.125 },
    { ...entry, project: "b", hours: 0.375 },
  ]);
  expect(summarize([dir])).toBe("alice\n  a               0.12\n  b               0.38\ntotal             0.50\n");
});

test.each([{ hours: "abc" }, { hours: "" }, { hours: "0x10" }, { person: undefined }])("rejects %p", (bad) => {
  expect(() => summarize([dirWith([{ ...entry, ...bad }])])).toThrow("invalid entry");
});
