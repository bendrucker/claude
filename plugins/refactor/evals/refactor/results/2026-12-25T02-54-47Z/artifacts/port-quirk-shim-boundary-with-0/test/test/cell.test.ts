import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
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

test("option values can be attached with =, and only a second = makes a formula", () => {
  const file = join(mkdtempSync("/var/tmp/cell-"), "s.tsv");
  expect(cell("set", "B1", "-v=1450", `-f=${file}`)).toEqual({ code: 0, out: 'B1 := "1450"' });
  cell("set", "B2", "--value==B1*0.3", `--file=${file}`);
  cell("set", "B3", "-v==B1", "-f", file);
  cell("set", "B4", "-v=", "-f", file);
  cell("set", "B5", "-v", "-f=x", "-f", file);
  expect(readFileSync(file, "utf8")).toBe("B1\t1450\nB2\t=B1*0.3\nB3\t=B1\nB4\t\nB5\t-f=x\n");
});

test("a mistyped long option writes nothing", () => {
  const file = join(mkdtempSync("/var/tmp/cell-"), "s.tsv");
  expect(cell("set", "B1", "-value", "1450", "-f", file).code).toBe(2);
  expect(cell("set", "B1", "-v1450", "-f", file).code).toBe(2);
  expect(existsSync(file)).toBe(false);
});

test("arguments after the reference are ignored", () => {
  const file = join(mkdtempSync("/var/tmp/cell-"), "s.tsv");
  expect(cell("set", "B1", "B2", "-v", "7", "-f", file)).toEqual({ code: 0, out: 'B1 := "7"' });
});
