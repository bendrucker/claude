#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// Port of bin/late-fees. It reproduces what that script does, which differs
// from the README's rules in several places.
import { readFileSync } from "node:fs";

const GRACE_DAYS = 10;
const MONTH_DAYS = 30;
const MONTHLY_RATE = 0.015;
const CAP_RATE = 0.12;
const WAIVED_UP_TO = 1;

/** Reads a leading number the way awk does: trailing text is ignored, no number is 0. */
function awkNumber(field = ""): number {
  const match = /^[ \t\n\v\f\r]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(field);
  return match ? Number(match[1]) : 0;
}

export function lateFee(amount: number, daysLate: number): number {
  const late = daysLate - GRACE_DAYS;
  if (late <= 0) return 0;
  const months = Math.trunc(late / MONTH_DAYS + 1);
  const fee = Math.min(amount * MONTHLY_RATE * months, amount * CAP_RATE);
  const cents = Math.trunc(fee * 100) / 100;
  return cents <= WAIVED_UP_TO ? 0 : cents;
}

export function lateFeeReport(csv: string): string {
  let output = "";
  let count = 0;
  let total = 0;
  for (const line of csv.split("\n").slice(1)) {
    const [id, amount, daysLate, status] = line.split(",");
    if (status === "paid") continue;
    const fee = lateFee(awkNumber(amount), awkNumber(daysLate));
    if (fee === 0) continue;
    output += `${id},${fee.toFixed(2)}\n`;
    total += fee;
    count++;
  }
  return `${output}total,${count},${total.toFixed(2)}\n`;
}

/** Returns the exit code: 1 without an argument, 2 for an unreadable file. */
function main(path: string | undefined): number {
  if (path === undefined) {
    console.error("usage: late-fees <invoices.csv>");
    return 1;
  }
  let csv = "";
  try {
    // latin1 keeps every byte of an id intact, whatever the file's encoding.
    csv = readFileSync(path === "-" ? 0 : path, "latin1");
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    console.error(`late-fees: ${message}`);
    // The original skips a directory with a warning and still prints a zero total.
    if (code !== "EISDIR") return 2;
  }
  process.stdout.write(Buffer.from(lateFeeReport(csv), "latin1"));
  return 0;
}

if (import.meta.main) {
  process.exitCode = main(process.argv[2]);
}
