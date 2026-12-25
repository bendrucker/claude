import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { exportTotals } from "../src/export";

const cli = (...args: string[]) => {
  const { exitCode, stdout, stderr } = Bun.spawnSync(["bun", "src/export.ts", ...args]);
  return { exitCode, stdout: stdout.toString("latin1"), stderr: stderr.toString() };
};

test("totals the sample ledger per payee, sorted", () => {
  expect(cli("data/october.csv")).toEqual({
    exitCode: 0,
    stdout: "payee,total\nEmployer,6400.00\nGrocer,-189.10\nLandlord,-1450.00\nUtility,-120.05\n",
    stderr: "",
  });
});

test("skips the header and rows without exactly three fields", () => {
  expect(exportTotals("d,p,a\n\n1,A,2\n1,A\n1,A,3,4")).toBe("payee,total\nA,2.00\n");
});

test("rounds each amount half away from zero before summing", () => {
  expect(exportTotals("h\n1,A,0.005\n1,A,0.005\n1,B,-0.005")).toBe("payee,total\nA,0.02\nB,-0.01\n");
});

test("reads a leading number, or zero without one", () => {
  expect(exportTotals("h\n1,A,7 \r\n1,B,5x\n1,C,abc\n1,D,\n1,E,1e3")).toBe(
    "payee,total\nA,7.00\nB,5.00\nC,0.00\nD,0.00\nE,1000.00\n",
  );
});

test("rounds a padded or bare-decimal amount by its sign", () => {
  expect(exportTotals("h\n1,A, 12\n1,B,.5\n1,C,-.5\n1,D, -7 ")).toBe("payee,total\nA,12.00\nB,0.50\nC,-0.50\nD,-7.00\n");
});

test("expands separator escapes in rows but not in the header", () => {
  expect(exportTotals("h\n1,A,1", { sep: "\\t", currency: "\\x24" })).toBe("payee\\ttotal\nA\t$1.00\n");
});

test("sorts whole lines, so the separator takes part in the order", () => {
  const csv = "h\n1,A,1\n1,A B,2";
  expect(exportTotals(csv)).toBe("payee,total\nA B,2.00\nA,1.00\n");
  expect(exportTotals(csv, { sep: "\t" })).toBe("payee\ttotal\nA\t1.00\nA B\t2.00\n");
});

test("passes bytes that are not UTF-8 through unchanged", () => {
  const dir = mkdtempSync(join(tmpdir(), "export-"));
  try {
    const file = join(dir, "latin1.csv");
    writeFileSync(file, Buffer.from("h\n1,Caf\xe9,1", "latin1"));
    expect(cli(file, "--sep", ";").stdout).toBe("payee;total\nCaf\xe9;1.00\n");
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("fails on an unreadable file or a flag without a value", () => {
  expect(cli("missing.csv")).toEqual({ exitCode: 1, stdout: "", stderr: "export: cannot read missing.csv\n" });
  expect(cli("data/october.csv", "--sep")).toMatchObject({ exitCode: 1, stdout: "" });
});
