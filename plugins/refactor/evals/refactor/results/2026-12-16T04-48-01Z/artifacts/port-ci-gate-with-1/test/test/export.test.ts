import { expect, test } from "bun:test";
import { awkEscapes, exportTotals } from "../src/export";

const CSV = "date,payee,amount\n2026-10-03,Grocer,-82.17\n2026-10-05,Employer,3200\n2026-10-09,Grocer,-45.6\n";

test("totals per payee in byte order after a header", () => {
  expect(exportTotals(CSV)).toEqual(["payee,total", "Employer,3200.00", "Grocer,-127.77"]);
});

test("skips the first line and rows without exactly three fields", () => {
  expect(exportTotals("x,First,1\nx,A,1,2\n\nx,B\nx,C,2")).toEqual(["payee,total", "C,2.00"]);
});

test("rounds each amount half away from zero and reads numeric prefixes", () => {
  expect(exportTotals("h\nx,A,0.005\nx,B,-0.005\nx,C,12abc\nx,D,+5x")).toEqual(["payee,total", "A,0.01", "B,-0.01", "C,12.00", "D,4.99"]);
});

test("decodes escapes in sep and currency for rows only", () => {
  expect(exportTotals("h\nx,A,1", { sep: "\\t", currency: "$" })).toEqual(["payee\\ttotal", "A\t$1.00"]);
});

test("decodes escapes as gawk -v does", () => {
  const warnings: string[] = [];
  expect(awkEscapes("\\x41\\101\\\\\\q\\", (w) => warnings.push(w))).toBe("AA\\q\\");
  expect(warnings).toEqual(["escape sequence `\\q' treated as plain `q'"]);
});
