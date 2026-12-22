import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { exportTotals } from "../src/export";

// Expected values were recorded from bin/export.sh.
const ledger = (...rows: string[]) => ["date,payee,amount", ...rows, ""].join("\n");
const run = (...args: string[]) => {
  const { status, stdout, stderr } = spawnSync("bun", ["src/export.ts", ...args], { encoding: "utf8" });
  return { status, stdout, stderr };
};

test("totals the sample ledger by payee", () => {
  expect(exportTotals(readFileSync("data/october.csv", "utf8"))).toBe(
    "payee,total\nEmployer,6400.00\nGrocer,-189.10\nLandlord,-1450.00\nUtility,-120.05\n",
  );
});

test("expands separator escapes in the rows but not the header", () => {
  expect(exportTotals(ledger("1,A,1"), { sep: "\\t", currency: "$" })).toBe("payee\\ttotal\nA\t$1.00\n");
});

test("sorts whole lines, not payees", () => {
  expect(exportTotals(ledger("1,Al,1", "1,Al Smith,2", "1,Zed,3", "1,al,4"))).toBe(
    "payee,total\nAl Smith,2.00\nAl,1.00\nZed,3.00\nal,4.00\n",
  );
});

test("skips rows without exactly three fields", () => {
  expect(exportTotals(ledger("", '1,"A, B",1', "1,A", "1,B,2"))).toBe("payee,total\nB,2.00\n");
  expect(exportTotals("")).toBe("payee,total\n");
});

test.each([
  ["5\r", "5.00"],
  ["-5 USD", "-5.00"],
  ["5 USD", "5.00"],
  [" 5 USD", "4.99"],
  ["1e3", "1000.00"],
  ["1.005", "1.00"],
  ["-0.285", "-0.28"],
  ["-0.001", "0.00"],
  ["n/a", "0.00"],
])("reads the amount %j as %s", (amount, total) => {
  expect(exportTotals(ledger(`1,X,${amount}`))).toBe(`payee,total\nX,${total}\n`);
});

test("command takes options on either side of the file", () => {
  expect(run("--sep", ";", "data/october.csv", "--currency", "€").stdout).toStartWith("payee;total\nEmployer;€6400.00\n");
});

test("command fails on an unreadable file or an option without a value", () => {
  expect(run("nope.csv")).toEqual({ status: 1, stdout: "", stderr: "export: cannot read nope.csv\n" });
  expect(run("data/october.csv", "--sep")).toEqual({ status: 1, stdout: "", stderr: "export: --sep needs a value\n" });
});
