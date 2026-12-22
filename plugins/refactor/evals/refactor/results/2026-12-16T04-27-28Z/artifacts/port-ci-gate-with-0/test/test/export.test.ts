import { expect, test } from "bun:test";
import { amountCents, awkEscapes, exportRows, fixed2 } from "../src/export";

test("totals per payee, sorted bytewise, skipping the header and malformed rows", () => {
  const ledger = "date,payee,amount\nd,b,-1.005\nd,a,2\nd,b,3\nd,bad\nd,x,1,2\n";
  expect(exportRows(ledger, ",", "")).toBe("a,2.00\nb,2.00\n");
});

test("reads amounts the way gawk does", () => {
  expect(amountCents("12abc").value).toBe(1200);
  expect(amountCents("+5x").value).toBe(499);
  expect(amountCents(" 5").value).toBe(500);
  expect(amountCents("0x10").value).toBe(0);
});

test("prints like printf %.2f", () => {
  expect(fixed2(70368744177664.125)).toBe("70368744177664.12");
  expect(fixed2(Infinity)).toBe("+inf");
  expect(fixed2(1e21)).toBe("1000000000000000000000.00");
});

test("applies awk -v escapes", () => {
  const warnings: string[] = [];
  expect(awkEscapes("\\t\\101\\q", (w) => warnings.push(w))).toBe("\tAq");
  expect(warnings).toEqual(["escape sequence `\\q' treated as plain `q'"]);
});
