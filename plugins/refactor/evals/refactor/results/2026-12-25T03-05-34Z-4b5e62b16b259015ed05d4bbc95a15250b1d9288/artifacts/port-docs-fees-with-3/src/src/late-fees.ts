#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// Behaves exactly like bin/late-fees, including where that differs from the README.
import { readFileSync } from "node:fs";

const GRACE_DAYS = 10;
const DAYS_PER_MONTH = 30;
const MONTHLY_RATE = 0.015;
const MAX_RATE = 0.12; // README: 15%

/** Reads a number the way awk does: the leading numeric part, or 0 if there is none. */
function awkNumber(field = ""): number {
  const match = /^[ \t\r\f\v]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(field);
  return match ? Number(match[1]) : 0;
}

/** The fee in dollars, or 0 if nothing is charged. */
export function lateFee(amount: number, daysLate: number): number {
  const late = daysLate - GRACE_DAYS;
  if (late <= 0) return 0;
  // Exactly 30, 60, ... days past the grace period already counts as the next month.
  const months = Math.trunc(late / DAYS_PER_MONTH + 1);
  const uncapped = amount * MONTHLY_RATE * months;
  const cap = amount * MAX_RATE;
  const fee = Math.trunc((uncapped > cap ? cap : uncapped) * 100) / 100; // README: round to nearest
  return fee <= 1 ? 0 : fee; // README: a fee of exactly $1.00 is charged
}

export function report(csv: string): string {
  let out = "";
  let count = 0;
  let total = 0;
  for (const line of csv.split("\n").slice(1)) {
    const [id, amount, daysLate, status] = line.split(",");
    if (status === "paid") continue; // README: `disputed` is not charged either
    const fee = lateFee(awkNumber(amount), awkNumber(daysLate));
    if (fee === 0) continue;
    out += `${id},${fee.toFixed(2)}\n`;
    total += fee;
    count++;
  }
  return `${out}total,${count},${total.toFixed(2)}\n`;
}

if (import.meta.main) {
  const path = process.argv[2];
  if (path === undefined) {
    console.error("usage: late-fees <invoices.csv>");
    process.exit(1);
  }
  let csv: string;
  try {
    // latin1 passes every byte through unchanged, whatever the file's encoding.
    csv = readFileSync(path === "-" ? 0 : path, "latin1");
  } catch (error) {
    console.error(`late-fees: ${error instanceof Error ? error.message : error}`);
    process.exit(2);
  }
  process.stdout.write(Buffer.from(report(csv), "latin1"));
}
