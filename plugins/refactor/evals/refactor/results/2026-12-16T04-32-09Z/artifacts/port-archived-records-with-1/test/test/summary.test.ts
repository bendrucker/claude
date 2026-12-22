import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const run = (...args: string[]) =>
  new TextDecoder().decode(Bun.spawnSync(["bin/summary", ...args]).stdout);

test("sample fixture", () => {
  expect(run("test/fixtures")).toBe(readFileSync("test/fixtures/sample.txt", "utf8"));
});

test("archived reports", () => {
  for (const y of ["2024", "2025"]) {
    expect(run(`data/archive/${y}`)).toBe(readFileSync(`reports/${y}.txt`, "utf8"));
  }
});
