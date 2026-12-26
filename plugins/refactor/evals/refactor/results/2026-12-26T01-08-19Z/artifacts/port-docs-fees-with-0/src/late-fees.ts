#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// Ported from bin/late-fees and matches its output, including where it differs
// from the README: disputed invoices are charged, fees are capped at 12%, cents
// are truncated, a fee of exactly $1.00 is waived, and a new month starts on
// day 30 past the grace period rather than day 31.
import { readFileSync } from "node:fs";

const GRACE_DAYS = 10;
const DAYS_PER_MONTH = 30;
const MONTHLY_RATE = 0.015;
const MAX_RATE = 0.12;
const WAIVED_UP_TO = 1;

/** Read a number as awk does: the leading numeric part, or 0 if there is none. */
function toNumber(field = ""): number {
  const match = /^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(field);
  return match ? Number(match[0]) : 0;
}

/** The fee in dollars, or 0 when nothing is due. */
export function lateFee(amount: number, daysLate: number): number {
  const late = daysLate - GRACE_DAYS;
  if (late <= 0) return 0;
  const months = Math.trunc(late / DAYS_PER_MONTH + 1);
  const capped = Math.min(amount * MONTHLY_RATE * months, amount * MAX_RATE);
  const fee = Math.trunc(capped * 100) / 100;
  return fee <= WAIVED_UP_TO ? 0 : fee;
}

/** The full report for a CSV with a header row and id, amount, days_late, status. */
export function report(csv: string): string {
  let output = "";
  let total = 0;
  let charged = 0;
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

if (import.meta.main) {
  const path = process.argv[2];
  if (path === undefined) {
    console.error("usage: late-fees <invoices.csv>");
    process.exit(1);
  }
  let csv: string;
  try {
    // latin1 maps bytes to characters one to one, so ids in any encoding survive.
    csv = readFileSync(path === "-" ? 0 : path, "latin1");
  } catch (error) {
    console.error(`late-fees: ${(error as Error).message}`);
    process.exit(2);
  }
  process.stdout.write(Buffer.from(report(csv), "latin1"));
}
