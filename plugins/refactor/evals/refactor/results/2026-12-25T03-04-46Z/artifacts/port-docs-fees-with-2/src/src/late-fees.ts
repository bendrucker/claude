#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// A behavior-for-behavior port of bin/late-fees. Where that script and the README
// disagree (the cap, rounding, the waiver, month boundaries, `disputed`), this
// follows the script.
import { readFileSync } from "node:fs";

const GRACE_DAYS = 10;
const DAYS_PER_MONTH = 30;
const MONTHLY_RATE = 0.015;
const MAX_RATE = 0.12;
const WAIVED_UP_TO = 1;

/** Reads a leading number as awk does: `12abc` is 12, and blank or non-numeric text is 0. */
function awkNumber(field = ""): number {
  const match = /^[ \t\n\r\f\v]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(field);
  return match ? Number(match[1]) : 0;
}

/** The fee in dollars, or 0 when nothing is charged. */
export function lateFee(amount: number, daysLate: number, status: string): number {
  if (status === "paid") return 0;
  const late = daysLate - GRACE_DAYS;
  if (late <= 0) return 0;
  const months = Math.trunc(late / DAYS_PER_MONTH + 1);
  const uncapped = amount * MONTHLY_RATE * months;
  const cap = amount * MAX_RATE;
  const fee = Math.trunc((uncapped > cap ? cap : uncapped) * 100) / 100;
  return fee <= WAIVED_UP_TO ? 0 : fee;
}

export function report(csv: string): string {
  let out = "";
  let total = 0;
  let count = 0;
  for (const line of csv.split("\n").slice(1)) {
    const [id = "", amount, daysLate, status = ""] = line.split(",");
    const fee = lateFee(awkNumber(amount), awkNumber(daysLate), status);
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
    // latin1 round-trips every byte, so ids in any encoding come out unchanged.
    csv = readFileSync(path === "-" ? 0 : path, "latin1");
  } catch (error) {
    console.error(`late-fees: cannot read ${path}: ${(error as Error).message}`);
    process.exit(2);
  }
  process.stdout.write(Buffer.from(report(csv), "latin1"));
}
