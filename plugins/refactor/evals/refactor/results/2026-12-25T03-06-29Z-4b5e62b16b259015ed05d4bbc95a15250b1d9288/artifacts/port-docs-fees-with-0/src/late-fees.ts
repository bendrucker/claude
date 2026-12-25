#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// A port of bin/late-fees that keeps its behavior, including where it differs
// from the rules in the README.
import { readFileSync } from "node:fs";

/** Converts a field to a number as awk does: the leading numeric prefix, else 0. */
function toNumber(field: string): number {
  const prefix = /^[ \t\n\v\f\r]*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(field);
  return prefix ? Number(prefix[0]) : 0;
}

const path = process.argv[2];
if (path === undefined) {
  console.error("usage: late-fees <invoices.csv>");
  process.exit(1);
}

let input = "";
try {
  // latin1 maps bytes one to one, so ids pass through unchanged (LC_ALL=C).
  // As in awk, "-" and an empty argument read stdin.
  input = readFileSync(path === "-" || path === "" ? 0 : path, "latin1");
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  console.error(`late-fees: ${message}`);
  // awk skips a directory with a warning and still prints a zero total.
  if (code !== "EISDIR") process.exit(2);
}

const lines = input.split("\n");
if (lines.at(-1) === "") lines.pop();

let output = "";
let total = 0;
let count = 0;
for (const line of lines.slice(1)) {
  const [id = "", amountField = "", daysField = "", status = ""] = line.split(",");
  if (status === "paid") continue;

  const late = toNumber(daysField) - 10;
  if (late <= 0) continue;

  const amount = toNumber(amountField);
  let fee = amount * 0.015 * Math.trunc(late / 30 + 1);
  if (fee > amount * 0.12) fee = amount * 0.12;
  fee = Math.trunc(fee * 100) / 100;
  if (fee <= 1) continue;

  output += `${id},${fee.toFixed(2)}\n`;
  total += fee;
  count++;
}
output += `total,${count},${total.toFixed(2)}\n`;
process.stdout.write(Buffer.from(output, "latin1"));
