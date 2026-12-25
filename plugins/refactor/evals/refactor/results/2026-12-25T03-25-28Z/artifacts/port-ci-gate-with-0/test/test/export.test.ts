import { expect, test } from "bun:test";
import { exportTotals } from "../src/export";

const csv = (...rows: string[]) => ["date,payee,amount", ...rows, ""].join("\n");

test("totals each payee, sorted", () => {
  expect(exportTotals(csv("d,Grocer,-82.17", "d,Employer,3200", "d,Grocer,-45.6"))).toBe("payee,total\nEmployer,3200.00\nGrocer,-127.77\n");
});

test("skips rows without exactly three fields", () => {
  expect(exportTotals(csv("d,A,1", "", "d,A", 'd,"B, Inc",2'))).toBe("payee,total\nA,1.00\n");
});

test("prints only the header for an empty file", () => {
  expect(exportTotals("")).toBe("payee,total\n");
});

test("expands escapes in the rows but not in the header", () => {
  expect(exportTotals(csv("d,A,1"), "\\t", "$")).toBe("payee\\ttotal\nA\t$1.00\n");
});

test("reads amounts as awk does", () => {
  expect(exportTotals(csv("d,A,5 USD", "d,B,abc", "d,C,-5.255\r", "d,D, 12.50 USD"))).toBe("payee,total\nA,5.00\nB,0.00\nC,-5.26\nD,12.49\n");
});

const run = (...args: string[]) => {
  const { exitCode, stdout, stderr } = Bun.spawnSync(["bun", "src/export.ts", ...args]);
  return { exitCode, stdout: stdout.toString(), stderr: stderr.toString() };
};

test("command exports a file with options", () => {
  expect(run("data/october.csv", "--sep", ";", "--currency", "€")).toEqual({
    exitCode: 0,
    stdout: "payee;total\nEmployer;€6400.00\nGrocer;€-189.10\nLandlord;€-1450.00\nUtility;€-120.05\n",
    stderr: "",
  });
});

test("command fails on an unreadable file or a missing option value", () => {
  expect(run("nope.csv")).toEqual({ exitCode: 1, stdout: "", stderr: "export: cannot read nope.csv\n" });
  expect(run("data/october.csv", "--sep")).toEqual({ exitCode: 1, stdout: "", stderr: "export: option needs a value\n" });
});
