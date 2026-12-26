#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// Ported from bin/late-fees and matches its behavior, including where that
// differs from the "Late Fees" rules in the README.
import { readFileSync, writeSync } from "node:fs";

const GRACE_DAYS = 10;
const DAYS_PER_MONTH = 30;
const MONTHLY_RATE = 0.015;
const MAX_RATE = 0.12;
const WAIVED_UP_TO = 1;

/** Reads a leading number the way awk does: "12abc" is 12, "" and "abc" are 0. */
function toNumber(field = ""): number {
  const match = /^[ \t\n\r\f\v]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(field);
  return match ? Number(match[1]) : 0;
}

/** The fee in dollars, or 0 when none is due. */
function lateFee(amount: number, daysLate: number): number {
  const late = daysLate - GRACE_DAYS;
  if (late <= 0) return 0;
  const months = Math.trunc(late / DAYS_PER_MONTH + 1);
  const fee = Math.min(amount * MONTHLY_RATE * months, amount * MAX_RATE);
  const cents = Math.trunc(fee * 100);
  return cents / 100 <= WAIVED_UP_TO ? 0 : cents / 100;
}

function report(csv: string): string {
  let output = "";
  let charged = 0;
  let total = 0;
  for (const line of csv.split("\n").slice(1)) {
    const [id, amount, daysLate, status] = line.split(",");
    if (status === "paid") continue;
    const fee = lateFee(toNumber(amount), toNumber(daysLate));
    if (fee === 0) continue;
    output += `${id},${fee.toFixed(2)}\n`;
    total += fee;
    charged++;
  }
  return `${output}total,${charged},${total.toFixed(2)}\n`;
}

/** Reads the file as latin1, so ids in any encoding pass through byte for byte. */
function readInput(path: string): string {
  try {
    return readFileSync(path === "-" || path === "" ? 0 : path, "latin1");
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    console.error(`late-fees: ${message}`);
    // awk skips a directory with a warning and reports on no invoices.
    if (code === "EISDIR") return "";
    process.exit(2);
  }
}

const path = process.argv[2];
if (path === undefined) {
  console.error("usage: late-fees <invoices.csv>");
  process.exit(1);
}
const output = Buffer.from(report(readInput(path)), "latin1");
for (let written = 0; written < output.length; ) {
  written += writeSync(1, output, written);
}
