import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { summarize } from "../src/summary";

const root = join(import.meta.dir, "..");
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "summary-"));
});
afterEach(() => rmSync(dir, { recursive: true }));

function write(records: unknown) {
  writeFileSync(join(dir, "2026-01.json"), JSON.stringify(records));
}

test("sample", () => {
  expect(summarize([join(root, "test/fixtures")])).toBe(readFileSync(join(root, "test/fixtures/sample.txt"), "utf8"));
});

test.each(["2024", "2025"])("archive %s matches its published report", (year) => {
  expect(summarize([join(root, "data/archive", year)])).toBe(readFileSync(join(root, `reports/${year}.txt`), "utf8"));
});

test("exact ties round to even", () => {
  write([
    { date: "2026-01-01", person: "a", project: "p", hours: 0.125 },
    { date: "2026-01-01", person: "a", project: "q", hours: 0.375 },
  ]);
  expect(summarize([dir])).toBe("a\n  p               0.12\n  q               0.38\ntotal             0.50\n");
});

test("missing directory is empty", () => {
  expect(summarize([join(dir, "nope")])).toBe("total             0.00\n");
});

test.each([{ person: "a", hours: "" }, { person: "a", hours: "0x10" }, { person: "a" }, { hours: 1 }])(
  "rejects %j",
  (record) => {
    write([record]);
    expect(() => summarize([dir])).toThrow("invalid entry at index 0");
  },
);
