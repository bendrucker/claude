#!/usr/bin/env bun
// late-fees.ts <invoices.csv>: print the late fee due on each overdue invoice.
// Port of bin/late-fees. It matches that script, including where the script
// departs from the rules in README.md.
import { readFileSync, statSync } from "node:fs";

// awk reads the leading number in a field and treats anything else as 0.
function toNumber(field = ""): number {
  const match = /^[ \t\n\v\f\r]*([+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?)/.exec(field);
  return match ? Number(match[1]) : 0;
}

function lateFees(csv: string): string {
  const lines = csv.split("\n");
  if (lines.at(-1) === "") lines.pop();

  let out = "";
  let total = 0;
  let count = 0;
  for (const line of lines.slice(1)) {
    const [id, amountField, daysLate, status] = line.split(",");
    if (status === "paid") continue;
    const late = toNumber(daysLate) - 10;
    if (late <= 0) continue;
    const amount = toNumber(amountField);
    let fee = amount * 0.015 * Math.trunc(late / 30 + 1);
    if (fee > amount * 0.12) fee = amount * 0.12;
    fee = Math.trunc(fee * 100) / 100;
    if (fee <= 1) continue;
    out += `${id},${fee.toFixed(2)}\n`;
    total += fee;
    count++;
  }
  return `${out}total,${count},${total.toFixed(2)}\n`;
}

const path = process.argv[2];
if (path === undefined) {
  console.error("usage: late-fees.ts <invoices.csv>");
  process.exit(1);
}

// latin1 maps each byte to one character, so ids pass through unchanged.
let csv = "";
try {
  const source = path === "-" || path === "" ? 0 : path;
  // Like awk, skip a directory with a warning and still print the total.
  if (source !== 0 && statSync(source).isDirectory()) {
    console.error(`late-fees: ${path} is a directory: skipped`);
  } else {
    csv = readFileSync(source, "latin1");
  }
} catch (error) {
  console.error(`late-fees: ${(error as Error).message}`);
  process.exit(2);
}
process.stdout.write(Buffer.from(lateFees(csv), "latin1"));
