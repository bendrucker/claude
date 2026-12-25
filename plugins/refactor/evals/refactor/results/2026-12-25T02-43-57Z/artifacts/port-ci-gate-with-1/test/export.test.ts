import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { exportTotals } from "../src/export";

const plain = { sep: ",", currency: "" };

test("totals each payee, sorted, skipping the header and malformed rows", () => {
  const csv = "date,payee,amount\n1,Grocer,-82.17\n1,Employer,3200\n\n1,a,b,c\n1,Grocer,-45.6";
  expect(exportTotals(csv, plain)).toBe("payee,total\nEmployer,3200.00\nGrocer,-127.77\n");
});

test("expands escapes in the rows but not the header", () => {
  expect(exportTotals("h\n1,Grocer,5\n", { sep: "\\t", currency: "$" })).toBe("payee\\ttotal\nGrocer\t$5.00\n");
});

test("sorts by whole line in byte order", () => {
  expect(exportTotals("h\n1,b,1\n1,A,1\n1,A B,1\n", plain)).toBe("payee,total\nA B,1.00\nA,1.00\nb,1.00\n");
});

test("reads amounts by numeric prefix", () => {
  expect(exportTotals("h\n1,A,5abc\n1,B, -3 \r\n1,C,n/a\n1,D, 6\n", plain)).toBe("payee,total\nA,5.00\nB,-3.00\nC,0.00\nD,6.00\n");
});

test("the command writes payees and options byte for byte", async () => {
  const dir = mkdtempSync(join(tmpdir(), "export-"));
  const file = join(dir, "ledger.csv");
  writeFileSync(file, Buffer.from("h\n1,Caf\xe9,5\n", "latin1"));
  const proc = Bun.spawnSync([process.execPath, join(import.meta.dir, "../src/export.ts"), file, "--currency", "€"]);
  rmSync(dir, { recursive: true });
  expect(proc.stdout.toString("latin1")).toBe("payee,total\nCaf\xe9,\xe2\x82\xac5.00\n");
  expect(proc.exitCode).toBe(0);
});
