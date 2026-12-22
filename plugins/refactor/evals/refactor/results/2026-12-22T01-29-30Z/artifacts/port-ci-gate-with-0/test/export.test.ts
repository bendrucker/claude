import { expect, test } from "bun:test";
import { flags } from "../src/args";
import { exportTotals } from "../src/export";

const csv = (...rows: string[]) => ["date,payee,amount", ...rows, ""].join("\n");

test("totals each payee, sorted", () => {
  expect(exportTotals(csv("d,Grocer,-82.17", "d,Employer,3200", "d,Grocer,-45.6"))).toBe("payee,total\nEmployer,3200.00\nGrocer,-127.77\n");
});

test("skips rows without exactly three fields", () => {
  expect(exportTotals(csv("d,A", "", "d,A,1,2", "d,B,1"))).toBe("payee,total\nB,1.00\n");
});

test("sorts whole lines, so a longer payee can come first", () => {
  expect(exportTotals(csv("d,A,1", "d,A B,1"))).toBe("payee,total\nA B,1.00\nA,1.00\n");
});

test("expands escapes in the rows but not the header", () => {
  expect(exportTotals(csv("d,A,1"), { sep: "\\t", currency: "$" })).toBe("payee\\ttotal\nA\t$1.00\n");
});

test("reads amounts as awk does", () => {
  const total = (amount: string) => exportTotals(csv(`d,A,${amount}`)).split("\n")[1];
  expect(["", "abc", "5abc", "+5abc", " 5 ", " 5", "+5", ".55", "5\r", "1e3", "0x10", "-0.001"].map(total)).toEqual(
    ["0.00", "0.00", "5.00", "4.99", "5.00", "5.00", "5.00", "0.55", "5.00", "1000.00", "0.00", "0.00"].map((t) => `A,${t}`),
  );
});

test("a flag without a value is an error", () => {
  expect(() => flags(["x.csv", "--sep"], ["sep"])).toThrow("--sep needs a value");
});
