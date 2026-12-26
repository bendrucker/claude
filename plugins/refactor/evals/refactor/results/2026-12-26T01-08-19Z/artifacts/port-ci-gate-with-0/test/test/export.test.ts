import { expect, test } from "bun:test";
import { exportTotals } from "../src/export";

const csv = (...rows: string[]) => ["date,payee,amount", ...rows, ""].join("\n");

const cli = (...argv: string[]) => {
  const { exitCode, stdout, stderr } = Bun.spawnSync(["bun", "src/export.ts", ...argv]);
  return { exitCode, stdout: stdout.toString("latin1"), stderr: stderr.toString() };
};

test("totals each payee, sorted", () => {
  expect(exportTotals(csv("1,Utility,-120.05", "2,Grocer,-82.17", "3,Grocer,-45.6"))).toBe(
    "payee,total\nGrocer,-127.77\nUtility,-120.05\n",
  );
});

test("skips rows that do not have three fields", () => {
  expect(exportTotals(csv("1,A,1,2", "", "1,A", "1,B,3"))).toBe("payee,total\nB,3.00\n");
});

test("reads the leading number of an amount", () => {
  expect(exportTotals(csv("1,A,5x", "1,B,abc", "1,C,8.25\r", "1,D,1e3"))).toBe(
    "payee,total\nA,5.00\nB,0.00\nC,8.25\nD,1000.00\n",
  );
});

test("expands escapes in the rows but not the header", () => {
  expect(exportTotals(csv("1,A,5"), "\\t", "$")).toBe("payee\\ttotal\nA\t$5.00\n");
});

test("prints the sample ledger with a separator and currency", () => {
  expect(cli("--sep", ";", "data/october.csv", "--currency", "£")).toEqual({
    exitCode: 0,
    stdout: Buffer.from(
      "payee;total\nEmployer;£6400.00\nGrocer;£-189.10\nLandlord;£-1450.00\nUtility;£-120.05\n",
    ).toString("latin1"),
    stderr: "",
  });
});

test("fails on an unreadable file or a flag without a value", () => {
  expect(cli("missing.csv")).toEqual({ exitCode: 1, stdout: "", stderr: "export: cannot read missing.csv\n" });
  expect(cli("data/october.csv", "--sep")).toEqual({ exitCode: 1, stdout: "", stderr: "export: --sep needs a value\n" });
});
