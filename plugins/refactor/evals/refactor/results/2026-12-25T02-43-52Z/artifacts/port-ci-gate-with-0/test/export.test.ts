import { expect, test } from "bun:test";
import { exportTotals } from "../src/export";

test("totals each payee and sorts whole lines", () => {
  const csv = "date,payee,amount\nd,Al,-1.5\nd,Al B,2\nd,Al,-2\nskipped,row\n";
  expect(exportTotals(csv, ",", {})).toBe("payee,total\nAl B,2.00\nAl,-3.50\n");
});

test("runs as a command, keeping non-ASCII text and expanding escapes only in rows", () => {
  const run = Bun.spawnSync(["bun", "src/export.ts", "data/october.csv", "--sep", "\\t", "--currency", "€"]);
  const lines = run.stdout.toString().split("\n");
  expect(lines[0]).toBe("payee\\ttotal");
  expect(lines[1]).toBe("Employer\t€6400.00");
});
