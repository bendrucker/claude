import { expect, test } from "bun:test";
import { flags } from "../src/args";
import { exportTotals } from "../src/export";

const csv = (...rows: string[]) => ["date,payee,amount", ...rows, ""].join("\n");

test("totals each payee in sorted order", () => {
  const ledger = csv("2026-10-03,Grocer,-82.17", "2026-10-05,Employer,3200", "2026-10-09,Grocer,-45.6");
  expect(exportTotals(ledger)).toBe("payee,total\nEmployer,3200.00\nGrocer,-127.77\n");
});

test("prints only the header for an empty ledger", () => {
  expect(exportTotals("")).toBe("payee,total\n");
});

test("skips rows without exactly three fields", () => {
  expect(exportTotals(csv('1,"Smith, J",1', "", "1,a", "1,b,3"))).toBe("payee,total\nb,3.00\n");
});

test("sorts whole lines, so the separator takes part in the order", () => {
  expect(exportTotals(csv("1,AB,1", "1,A,1", "1,A B,1"))).toBe("payee,total\nA B,1.00\nA,1.00\nAB,1.00\n");
});

test("expands escapes in the rows but not in the header", () => {
  expect(exportTotals(csv("1,a,1"), { sep: "\\t", currency: "$" })).toBe("payee\\ttotal\na\t$1.00\n");
});

test("reads amounts as awk does", () => {
  const ledger = csv("1,a,abc", "1,b,", "1,c,-5abc", "1,d,+5abc", "1,e,1e3", "1,f,2.005\r");
  expect(exportTotals(ledger)).toBe("payee,total\na,0.00\nb,0.00\nc,-5.00\nd,4.99\ne,1000.00\nf,2.01\n");
});

test("rejects a flag without a value", () => {
  expect(() => flags(["a.csv", "--sep"], ["sep"])).toThrow("--sep needs a value");
});
