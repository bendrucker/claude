#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
// Port of bin/late-fees. It matches that script, including where the script
// differs from the README.
import { readFileSync, writeSync } from "node:fs";

const GRACE_DAYS = 10;
const DAYS_PER_MONTH = 30;
const MONTHLY_RATE = 0.015;
const MAX_RATE = 0.12;
const WAIVED_UP_TO = 1;

/** Reads a field the way awk does: its leading number, or 0 if it has none. */
function toNumber(field = ""): number {
  const match = /^[ \t\n\v\f\r]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(field);
  return match ? Number(match[1]) : 0;
}

function lateFee(amount: number, daysLate: number): number {
  const late = daysLate - GRACE_DAYS;
  if (late <= 0) return 0;
  const months = Math.trunc(late / DAYS_PER_MONTH + 1);
  const fee = Math.min(amount * MONTHLY_RATE * months, amount * MAX_RATE);
  return Math.trunc(fee * 100) / 100;
}

export function lateFees(csv: string): string {
  const rows = csv.split("\n").slice(1);
  let out = "";
  let count = 0;
  let total = 0;
  for (const row of rows) {
    const [id, amount, daysLate, status] = row.split(",");
    if (status === "paid") continue;
    const fee = lateFee(toNumber(amount), toNumber(daysLate));
    if (fee <= WAIVED_UP_TO) continue;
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
    // latin1 passes every byte of an id through unchanged.
    csv = readFileSync(path === "-" ? 0 : path, "latin1");
  } catch (error) {
    console.error(`late-fees: ${(error as Error).message}`);
    process.exit(2);
  }
  const output = Buffer.from(lateFees(csv), "latin1");
  for (let sent = 0; sent < output.length; ) sent += writeSync(1, output, sent);
}
