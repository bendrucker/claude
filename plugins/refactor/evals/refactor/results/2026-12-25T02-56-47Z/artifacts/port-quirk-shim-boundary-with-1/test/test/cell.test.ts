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

test("-v=text stores text, and only a value's own = makes a formula", () => {
  const file = join(mkdtempSync("/var/tmp/cell-"), "s.tsv");
  cell("set", "B1", "-v=1450", `-f=${file}`);
  cell("set", "B2", "-v", "=B1*0.3", "-f", file);
  cell("set", "B3", "-v==B1*2", "-f", file);
  cell("set", "B4", "--value", "-v=1", "-f", file);
  expect(readFileSync(file, "utf8")).toBe("B1\t1450\nB2\t=B1*0.3\nB3\t=B1*2\nB4\t-v=1\n");
});

test("rejects -vtext and --, and ignores arguments after the ref", () => {
  const file = join(mkdtempSync("/var/tmp/cell-"), "s.tsv");
  expect(cell("set", "B1", "-v1450", "-f", file).code).toBe(2);
  expect(cell("set", "B1", "-v", "1", "-f", file, "--").code).toBe(2);
  expect(cell("set", "B1", "-v", "two", "words", "-f", file)).toEqual({ code: 0, out: 'B1 := "two"' });
});
