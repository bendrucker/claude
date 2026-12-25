#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// Port of bin/late-fees. It matches that script's output, which differs from
// the README's rules in several places; each one is marked "README:" below.

import { readFileSync } from "node:fs";

const GRACE_DAYS = 10;
const DAYS_PER_MONTH = 30;
const MONTHLY_RATE = 0.015;
const MAX_RATE = 0.12; // README: 15%
const WAIVED_UP_TO = 1; // README: a fee of exactly $1.00 is charged

/** Reads a number the way awk does: a leading numeric prefix, or 0 without one. */
function toNumber(field: string | undefined): number {
  const prefix = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(field ?? "");
  return prefix ? Number(prefix[1]) : 0;
}

/** The fee in dollars, or 0 if nothing is charged. */
function lateFee(amount: number, daysLate: number): number {
  const late = daysLate - GRACE_DAYS;
  if (late <= 0) {
    return 0;
  }
  // README: a started month counts as one, so exactly 30 days is 1 month. Here it is 2.
  const months = Math.trunc(late / DAYS_PER_MONTH + 1);
  const fee = Math.min(amount * MONTHLY_RATE * months, amount * MAX_RATE);
  // README: rounded to the nearest cent. Here the fraction of a cent is dropped.
  const cents = Math.trunc(fee * 100) / 100;
  return cents <= WAIVED_UP_TO ? 0 : cents;
}

export function report(csv: string): string {
  let output = "";
  let count = 0;
  let total = 0;
  for (const line of csv.split("\n").slice(1)) {
    const [id = "", amount, daysLate, status] = line.split(",");
    // README: `disputed` invoices are not charged either.
    if (status === "paid") {
      continue;
    }
    const fee = lateFee(toNumber(amount), toNumber(daysLate));
    if (fee === 0) {
      continue;
    }
    output += `${id},${fee.toFixed(2)}\n`;
    total += fee;
    count++;
  }
  return `${output}total,${count},${total.toFixed(2)}\n`;
}

/** Reads the input as latin1, so that bytes that are not UTF-8 pass through unchanged. */
function readInput(path: string): string {
  try {
    // As with awk, "-" and an empty path mean stdin.
    return readFileSync(path === "-" || path === "" ? 0 : path, "latin1");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EISDIR") {
      // awk skips a directory with a warning and reports no fees.
      console.error(`late-fees: warning: ${path} is a directory: skipped`);
      return "";
    }
    throw error;
  }
}

function main(path: string | undefined): number {
  if (path === undefined) {
    console.error("usage: late-fees <invoices.csv>");
    return 1;
  }
  let csv: string;
  try {
    csv = readInput(path);
  } catch (error) {
    console.error(`late-fees: ${(error as Error).message}`);
    return 2;
  }
  process.stdout.write(Buffer.from(report(csv), "latin1"));
  return 0;
}

if (import.meta.main) {
  process.exitCode = main(process.argv[2]);
}
