#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// A port of bin/late-fees that keeps its behavior exactly, including where that
// differs from the README: the 12% cap, truncation to whole cents, the waiver of
// a fee of exactly $1.00, the charge on `disputed` invoices, and the extra month
// at each exact multiple of 30 days.
import { readFileSync } from "node:fs";

const GRACE_DAYS = 10;
const DAYS_PER_MONTH = 30;
const MONTHLY_RATE = 0.015;
const MAX_RATE = 0.12;
const WAIVED_UP_TO = 1;

// Reads a field the way awk does: the leading number, or 0 if there is none.
function toNumber(field = ""): number {
  const match = /^[ \t\r\f\v]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(field);
  return match ? Number(match[1]) : 0;
}

function lateFee(amount: number, daysLate: number): number {
  const late = daysLate - GRACE_DAYS;
  if (late <= 0) return 0;
  // Keep the order of operations: it decides which way a borderline cent truncates.
  const fee = amount * MONTHLY_RATE * Math.trunc(late / DAYS_PER_MONTH + 1);
  const capped = Math.min(fee, amount * MAX_RATE);
  const cents = Math.trunc(capped * 100) / 100;
  return cents <= WAIVED_UP_TO ? 0 : cents;
}

export function lateFees(csv: string): string {
  let output = "";
  let total = 0;
  let count = 0;
  for (const line of csv.split("\n").slice(1)) {
    const [id, amount, daysLate, status] = line.split(",");
    if (status === "paid") continue;
    const fee = lateFee(toNumber(amount), toNumber(daysLate));
    if (fee === 0) continue;
    output += `${id},${fee.toFixed(2)}\n`;
    total += fee;
    count++;
  }
  return `${output}total,${count},${total.toFixed(2)}\n`;
}

function main(path: string | undefined): void {
  if (path === undefined) {
    console.error("usage: late-fees <invoices.csv>");
    process.exitCode = 1;
    return;
  }
  let csv = "";
  try {
    // latin1 keeps every byte of an id as it was, whatever the file's encoding.
    csv = readFileSync(path === "-" || path === "" ? 0 : path, "latin1");
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    console.error(`late-fees: ${message}`);
    // As in awk, a directory counts as empty input; any other failure is fatal.
    if (code !== "EISDIR") {
      process.exitCode = 2;
      return;
    }
  }
  process.stdout.write(Buffer.from(lateFees(csv), "latin1"));
}

if (import.meta.main) main(process.argv[2]);
