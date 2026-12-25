import { expect, test } from "bun:test";
import { exportTotals } from "../src/export";

const ledger = (...rows: string[]) => ["date,payee,amount", ...rows, ""].join("\n");
const cli = (...args: string[]) => {
  const run = Bun.spawnSync(["bun", "src/export.ts", ...args]);
  return { code: run.exitCode, out: run.stdout.toString(), err: run.stderr.toString() };
};

test("totals each payee, sorted", () => {
  expect(cli("data/october.csv")).toEqual({
    code: 0,
    out: "payee,total\nEmployer,6400.00\nGrocer,-189.10\nLandlord,-1450.00\nUtility,-120.05\n",
    err: "",
  });
});

test("skips rows without exactly three fields", () => {
  expect(exportTotals(ledger("d,A,1", "", "d,A", 'd,"A, B",2'))).toBe("payee,total\nA,1.00\n");
});

test("expands separator escapes in rows but not in the header", () => {
  expect(exportTotals(ledger("d,A,1"), "\\t", "$")).toBe("payee\\ttotal\nA\t$1.00\n");
});

test("counts the leading number of a malformed amount, as awk does", () => {
  const rows = ["d,a,12abc", "d,b,+5x", "d,c,abc", "d,e,1e3", "d,f,0x10"];
  expect(exportTotals(ledger(...rows))).toBe("payee,total\na,12.00\nb,4.99\nc,0.00\ne,1000.00\nf,0.00\n");
});

test("fails on an unreadable file and on a flag without a value", () => {
  expect(cli("nope.csv")).toEqual({ code: 1, out: "", err: "export: cannot read nope.csv\n" });
  expect(cli("data/october.csv", "--sep").code).toBe(1);
});
