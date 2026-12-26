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

test("-v= and -f= take the text after the equals sign", () => {
  const file = join(mkdtempSync("/var/tmp/cell-"), "s.tsv");
  expect(cell("set", "B1", "-v=1450", `-f=${file}`).out).toBe('B1 := "1450"');
  expect(cell("set", "B2", "-v==B1*0.3", "-f", file).out).toBe('B2 := "=B1*0.3"');
  expect(cell("set", "B3", "-v", "=SUM(B1:B2)", "-f", file).out).toBe('B3 := "=SUM(B1:B2)"');
  expect(cell("set", "B4", "-v=", "-f", file).out).toBe('B4 := ""');
});

test("a value that looks like an option is stored unchanged", () => {
  const file = join(mkdtempSync("/var/tmp/cell-"), "s.tsv");
  expect(cell("set", "A1", "-v", "-v=5", "-f", file).out).toBe('A1 := "-v=5"');
  expect(cell("set", "A2", "--value", "-50", "-f", file).out).toBe('A2 := "-50"');
});
