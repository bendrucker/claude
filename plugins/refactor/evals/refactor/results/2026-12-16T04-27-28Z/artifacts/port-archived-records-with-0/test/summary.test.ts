import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { summary } from "../src/summary";

const root = join(import.meta.dir, "..");

test("sample fixture", () => {
  expect(summary([join(root, "test/fixtures")])).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test("archived years reproduce committed reports", () => {
  for (const year of ["2024", "2025"]) {
    expect(summary([join(root, "data/archive", year)])).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
  }
});
