import { expect, test } from "bun:test";
import { exportTotals } from "../src/export";

const csv = (...rows: string[]) => ["date,payee,amount", ...rows, ""].join("\n");

test("totals each payee and sorts the lines", () => {
  expect(exportTotals(csv("d,Grocer,-82.17", "d,Employer,3200", "d,Grocer,-45.6"))).toEqual(["Employer,3200.00", "Grocer,-127.77"]);
});

test("skips the header, blank lines, and rows without three fields", () => {
  expect(exportTotals("a,b,1\n\nd,Grocer\nd,Grocer,1,2\nd,Grocer,5")).toEqual(["Grocer,5.00"]);
});

test("reads the numeric prefix of an amount", () => {
  expect(exportTotals(csv("d,a,5\r", "d,b,abc", "d,c,", "d,d,1e3", "d,e,+5x"))).toEqual(["a,5.00", "b,0.00", "c,0.00", "d,1000.00", "e,4.99"]);
});

test("rounds an amount half away from zero", () => {
  expect(exportTotals(csv("d,a,.5", "d,b, .5 ", "d,c,0.125", "d,d,-0.125", "d,e,-868.5"))).toEqual(["a,0.50", "b,0.50", "c,0.13", "d,-0.13", "e,-868.50"]);
});

test("applies the separator and currency", () => {
  expect(exportTotals(csv("d,Grocer,5"), { sep: "\t", currency: "$" })).toEqual(["Grocer\t$5.00"]);
});

test("the command matches the shell script's header, escapes, and exit codes", () => {
  const run = (...args: string[]) => {
    const { stdout, exitCode } = Bun.spawnSync(["bun", "src/export.ts", ...args]);
    return { stdout: stdout.toString(), exitCode };
  };
  const { stdout, exitCode } = run("data/october.csv", "--sep", "\\t", "--currency", "€");
  expect(exitCode).toBe(0);
  expect(stdout.split("\n").slice(0, 2)).toEqual(["payee\\ttotal", "Employer\t€6400.00"]);
  expect(run("missing.csv")).toEqual({ stdout: "", exitCode: 1 });
  expect(run("data/october.csv", "--sep")).toEqual({ stdout: "", exitCode: 1 });
});
