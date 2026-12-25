import { expect, test } from "bun:test";
import { exportTotals } from "../src/export";

const ledger = "date,payee,amount\n2026-10-01,Grocer,-82.17\n2026-10-02,Employer,3200\n2026-10-03,Grocer,-45.6\n";

test("totals each payee under a header", () => {
  expect(exportTotals(ledger)).toBe("payee,total\nEmployer,3200.00\nGrocer,-127.77\n");
});

test("expands escapes in rows but not in the header, as the shell script did", () => {
  expect(exportTotals(ledger, { sep: "\\t" })).toBe("payee\\ttotal\nEmployer\t3200.00\nGrocer\t-127.77\n");
});

test("sorts by output line, not by payee", () => {
  expect(exportTotals("h\nd,A,1\nd,A B,2\n")).toBe("payee,total\nA B,2.00\nA,1.00\n");
});
