import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatHours, summarize } from "../src/summary";

const root = join(import.meta.dir, "..");
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "summary-"));
});
afterEach(() => rmSync(dir, { recursive: true }));

const write = (records: unknown) => writeFileSync(join(dir, "2024-07.json"), JSON.stringify(records));

test("sample", () => {
  expect(summarize([join(root, "test/fixtures")])).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test.each(["2024", "2025"])("the %s archive reproduces its report", (year) => {
  expect(summarize([join(root, "data/archive", year)])).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
});

test("counts archived records with string hours and no project", () => {
  write([
    { date: "2024-07-01", person: "chen", project: "", hours: "1.5 " },
    { date: "2024-07-02", person: "chen", hours: "2" },
  ]);
  expect(summarize([dir])).toBe("chen\n  unassigned      3.50\ntotal             3.50\n");
});

test.each(["", "abc", "0x10", null])("rejects hours of %p", (hours) => {
  write([{ date: "2024-07-01", person: "chen", project: "infra", hours }]);
  expect(() => summarize([dir])).toThrow("invalid entry");
});

test("a missing directory has no entries", () => {
  expect(summarize([join(dir, "missing")])).toBe("total             0.00\n");
});

test("rounds exact ties to the even digit", () => {
  expect([0.125, 0.375, 2.625, 2.875].map(formatHours)).toEqual(["0.12", "0.38", "2.62", "2.88"]);
});
