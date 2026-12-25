import { expect, test } from "bun:test";
import { exportTotals } from "../src/export";

const style = { sep: ",", currency: "" };

test("totals each payee and skips rows without three fields", () => {
  const csv = "date,payee,amount\n1,B,-0.125\n2,A,3\n3,B,-1\nbad,row\n";
  expect(exportTotals(csv, style)).toBe("payee,total\nA,3.00\nB,-1.13\n");
});

test("sorts whole lines, so a space sorts before the separator", () => {
  const csv = "h\n1,A,1\n2,A B,2\n";
  expect(exportTotals(csv, style)).toBe("payee,total\nA B,2.00\nA,1.00\n");
});

test("expands escapes in rows but not in the header", () => {
  expect(exportTotals("h\n1,A,1\n", { sep: "\\t", currency: "$" })).toBe("payee\\ttotal\nA\t$1.00\n");
});
