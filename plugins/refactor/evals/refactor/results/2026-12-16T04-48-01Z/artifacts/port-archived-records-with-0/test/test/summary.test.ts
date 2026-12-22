import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { summarize } from "../src/summary";

const root = join(import.meta.dir, "..");

test("sample fixture", () => {
  expect(summarize([join(root, "test/fixtures")])).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test("reproduces archived year-end reports", () => {
  for (const year of ["2024", "2025"]) {
    expect(summarize([join(root, `data/archive/${year}`)])).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
  }
});
