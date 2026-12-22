import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { summarize } from "../src/summary";

const root = join(import.meta.dir, "..");

test("sample fixture", () => {
  const expected = readFileSync(join(root, "test/fixtures/sample.txt"), "utf8");
  expect(summarize([join(root, "test/fixtures")])).toBe(expected);
});

test.each(["2024", "2025"])("archived %s still matches its report", (year) => {
  const expected = readFileSync(join(root, `reports/${year}.txt`), "utf8");
  expect(summarize([join(root, "data/archive", year)])).toBe(expected);
});

test("exact ties round to the even digit", () => {
  const dir = mkdtempSync(join(tmpdir(), "summary-"));
  const entries = [
    { person: "a", project: "down", hours: 0.125 },
    { person: "a", project: "up", hours: 0.375 },
  ];
  writeFileSync(join(dir, "2026-01.json"), JSON.stringify(entries));
  expect(summarize([dir])).toBe("a\n  down            0.12\n  up              0.38\ntotal             0.50\n");
});
