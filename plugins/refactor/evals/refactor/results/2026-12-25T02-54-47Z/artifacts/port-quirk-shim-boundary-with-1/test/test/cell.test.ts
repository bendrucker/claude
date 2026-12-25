import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { join } from "node:path";

const cell = (...args: string[]) => {
  const proc = Bun.spawnSync(["bun", "bin/cell.ts", ...args], { stdout: "pipe", stderr: "pipe" });
  return { code: proc.exitCode, out: proc.stdout.toString().trim() };
};

test("set appends and get reads the latest value", () => {
  const file = join(mkdtempSync("/var/tmp/cell-"), "s.tsv");
  expect(cell("set", "C4", "-v", "12", "-f", file)).toEqual({ code: 0, out: 'C4 := "12"' });
  cell("set", "C4", "--value", "13", "-f", file);
  expect(cell("get", "C4", "-f", file).out).toBe("13");
  expect(readFileSync(file, "utf8")).toBe("C4\t12\nC4\t13\n");
});

test("rejects a bad cell reference", () => {
  expect(cell("set", "c4", "-v", "1").code).toBe(2);
});

test("the first = after an option is a separator, not part of the contents", () => {
  const file = join(mkdtempSync("/var/tmp/cell-"), "s.tsv");
  const set = (...args: string[]) => cell("set", "B1", ...args, `-f=${file}`).out;
  expect(set("-v=1450")).toBe('B1 := "1450"');
  expect(set("--value=1450")).toBe('B1 := "1450"');
  expect(set("-v==B2*2")).toBe('B1 := "=B2*2"');
  expect(set("-v", "=B2*2")).toBe('B1 := "=B2*2"');
  expect(set("-v=")).toBe('B1 := ""');
  expect(set("-v", "-v=3")).toBe('B1 := "-v=3"');
});

test("rejects attached short values and --", () => {
  const file = join(mkdtempSync("/var/tmp/cell-"), "s.tsv");
  expect(cell("set", "B1", "-v12", "-f", file).code).toBe(2);
  expect(cell("set", "B1", "-value=12", "-f", file).code).toBe(2);
  expect(cell("set", "-v", "12", "-f", file, "--", "B1").code).toBe(2);
});
