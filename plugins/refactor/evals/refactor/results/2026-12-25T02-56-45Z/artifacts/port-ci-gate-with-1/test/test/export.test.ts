import { expect, test } from "bun:test";
import { exportTotals } from "../src/export";

const csv = "date,payee,amount\nd,A,1\nd,A B,-0.005\nd,A,2.5\nskipped,line\n";

test("totals per payee, ordered by whole output line", () => {
  expect(exportTotals(csv, { sep: ",", currency: "" })).toBe("payee,total\nA B,-0.01\nA,3.50\n");
});

test("expands escapes in rows but not in the header", () => {
  expect(exportTotals(csv, { sep: "\\t", currency: "$" })).toBe("payee\\ttotal\nA\t$3.50\nA B\t$-0.01\n");
});
