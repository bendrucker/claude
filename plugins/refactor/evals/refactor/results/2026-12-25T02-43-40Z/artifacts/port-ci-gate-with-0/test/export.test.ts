import { expect, test } from "bun:test";
import { exportTotals } from "../src/export";

const ledger = (...rows: string[]) => ["date,payee,amount", ...rows, ""].join("\n");

test("totals each payee and skips rows without three fields", () => {
  const csv = ledger("d,Grocer,-82.17", "d,Grocer,-45.6", "d,Employer,3200", "d,a,b,1", "");
  expect(exportTotals(csv)).toBe("payee,total\nEmployer,3200.00\nGrocer,-127.77\n");
});

test("sorts whole lines by byte, as sort does", () => {
  expect(exportTotals(ledger("d,Al,1", "d,Al Co,1"))).toBe("payee,total\nAl Co,1.00\nAl,1.00\n");
});

test("expands escapes in rows but not in the header", () => {
  expect(exportTotals(ledger("d,Grocer,1"), "\\t", "$")).toBe("payee\\ttotal\nGrocer\t$1.00\n");
});
