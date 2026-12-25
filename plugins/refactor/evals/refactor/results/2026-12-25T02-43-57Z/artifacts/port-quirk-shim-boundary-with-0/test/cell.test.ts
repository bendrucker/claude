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

test.each([
  ["-v=1450", "1450"],
  ["-v==B1*0.3", "=B1*0.3"],
  ["-v=", ""],
  ["--value==B1*0.3", "=B1*0.3"],
])("set %s stores %j", (option, stored) => {
  const file = join(mkdtempSync("/var/tmp/cell-"), "s.tsv");
  expect(cell("set", "B1", option, `-f=${file}`).code).toBe(0);
  expect(readFileSync(file, "utf8")).toBe(`B1\t${stored}\n`);
});

test.each(["=B1*0.3", "-50", "-v=3", "--file=x", "--"])("set -v %s stores the next argument as is", (value) => {
  const file = join(mkdtempSync("/var/tmp/cell-"), "s.tsv");
  expect(cell("set", "B1", "-v", value, "-f", file).code).toBe(0);
  expect(readFileSync(file, "utf8")).toBe(`B1\t${value}\n`);
});

test("ignores arguments after the ref", () => {
  const file = join(mkdtempSync("/var/tmp/cell-"), "s.tsv");
  expect(cell("set", "B1", "-v", "Rent", "money", "-f", file)).toEqual({ code: 0, out: 'B1 := "Rent"' });
});
