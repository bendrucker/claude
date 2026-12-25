import { expect, test } from "bun:test";
import { exportTotals } from "../src/export";

test("totals per payee in byte order of the output lines", () => {
  const csv = "date,payee,amount\nd,Al,1\nd,Al Co,2\nd,Al,0.5\nskipped,line\n";
  expect(exportTotals(csv)).toBe("payee,total\nAl Co,2.00\nAl,1.50\n");
});

test("expands escapes in rows but not in the header", () => {
  expect(exportTotals("h\nd,A,-5\n", { sep: "\\t", currency: "$" })).toBe("payee\\ttotal\nA\t$-5.00\n");
});
