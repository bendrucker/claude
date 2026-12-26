import { expect, test } from "bun:test";
import { exportTotals } from "../src/export";

const csv = (...rows: string[]) => ["date,payee,amount", ...rows, ""].join("\n");

test("totals per payee, sorted by payee", () => {
  expect(exportTotals(csv("d,Utility,-120.05", "d,Grocer,-82.17", "d,Grocer,-45.6"))).toBe("payee,total\nGrocer,-127.77\nUtility,-120.05");
});

test("applies the separator and currency, leaving escapes literal in the header", () => {
  expect(exportTotals(csv("d,Grocer,5"), "\\t", "$")).toBe("payee\\ttotal\nGrocer\t$5.00");
});

test("skips rows without exactly three fields", () => {
  expect(exportTotals(csv("d,Grocer,5", "", 'd,"a,b",5', "d,Grocer"))).toBe("payee,total\nGrocer,5.00");
});

test("reads amounts the way awk does", () => {
  expect(exportTotals(csv("d,a,5\r", "d,b,abc", "d,c,5x", "d,d, 5x", "d,e,1e3", "d,f,"))).toBe(
    "payee,total\na,5.00\nb,0.00\nc,5.00\nd,4.99\ne,1000.00\nf,0.00",
  );
});

test("prints only the header for an empty file", () => {
  expect(exportTotals("")).toBe("payee,total");
});
