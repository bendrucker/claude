import { expect, test } from "bun:test";
import { exportTotals } from "../src/export";

const ledger = (...rows: string[]) => ["date,payee,amount", ...rows].join("\n");

test("totals per payee and skips rows without three fields", () => {
  expect(exportTotals(ledger("d,B,1.10", "d,A,-2", "d,B,2.20", "", "d,C", "d,C,1,2"))).toBe("payee,total\nA,-2.00\nB,3.30\n");
});

test("sorts whole lines, not payee names", () => {
  expect(exportTotals(ledger("d,A,1", "d,A B,1"))).toBe("payee,total\nA B,1.00\nA,1.00\n");
});

test("interprets escapes in the rows but not in the header", () => {
  expect(exportTotals(ledger("d,A,1"), { sep: "\\t" })).toBe("payee\\ttotal\nA\t1.00\n");
});

test("rounds amounts as awk did", () => {
  expect(exportTotals(ledger("d,A,1.005", "d,B, 5\r", "d,C, 5x", "d,D,n/a"))).toBe("payee,total\nA,1.00\nB,5.00\nC,4.99\nD,0.00\n");
});
