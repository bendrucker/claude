// Spend per category from a bank export: date,amount,category with a header row.
import { accessSync, constants } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("usage: report.ts <export.csv>");
  process.exit(1);
}
try {
  accessSync(file, constants.R_OK);
} catch {
  console.error(`report: cannot read ${file}`);
  process.exit(2);
}
const input = Bun.file(file);
const rows = (await input.text())
  .replace(/\r/g, "")
  .split("\n")
  .slice(1)
  .filter((line) => line.length > 0);
if (rows.length === 0) {
  process.stdout.write("no rows\r\n");
  process.exit(0);
}

// awk's string-to-number: the longest leading decimal number, else 0 ("12abc" is 12, "x" and "0x10" are 0).
const awkNumber = (text: string) => {
  const match = /^[ \t\n]*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(text);
  return match ? Number(match[0]) : 0;
};

// printf "%.2f": rounds the exact binary value, ties to even. toFixed breaks ties away from zero,
// and an exact tie at 2 decimals only happens when x*8 is odd (x ends in .125/.375/.625/.875).
const fixed2 = (x: number) => {
  if (Number.isInteger(x * 8) && !Number.isInteger(x * 4)) {
    const scaled = x * 100;
    const lower = Math.floor(scaled);
    return ((lower % 2 === 0 ? lower : lower + 1) / 100).toFixed(2);
  }
  return x.toFixed(2);
};

const sums = new Map<string, number>();
for (const row of rows) {
  const fields = row.split(",");
  if (fields.length !== 3) continue;
  sums.set(fields[2], (sums.get(fields[2]) ?? 0) + awkNumber(fields[1]));
}
const lines = [...sums].map(([category, sum]) => `${category.padEnd(12)} ${fixed2(sum).padStart(10)}\r\n`);
process.stdout.write(lines.sort().join(""));
