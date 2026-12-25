#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// Reproduces bin/late-fees exactly, including where it departs from the rules in README.md.
import { readFileSync } from "node:fs";

const GRACE_DAYS = 10;
const DAYS_PER_MONTH = 30;
const MONTHLY_RATE = 0.015;
const MAX_RATE = 0.12;
const WAIVED_UP_TO = 1;

/** Reads a field as awk does: its leading decimal number, or 0 if there is none. */
function toNumber(field = ""): number {
  const match = /^[ \t\r\f\v]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(field);
  return Number(match?.[1] ?? 0);
}

function lateFee(amount: number, daysLate: number): number {
  const late = daysLate - GRACE_DAYS;
  if (late <= 0) return 0;
  const months = Math.trunc(late / DAYS_PER_MONTH + 1);
  const fee = Math.min(amount * MONTHLY_RATE * months, amount * MAX_RATE);
  const cents = Math.trunc(fee * 100);
  return cents / 100;
}

export function lateFees(csv: string): string {
  const lines: string[] = [];
  let total = 0;
  for (const row of csv.split("\n").slice(1)) {
    const [id, amount, daysLate, status] = row.split(",");
    if (status === "paid") continue;
    const fee = lateFee(toNumber(amount), toNumber(daysLate));
    if (fee <= WAIVED_UP_TO) continue;
    lines.push(`${id},${fee.toFixed(2)}\n`);
    total += fee;
  }
  return `${lines.join("")}total,${lines.length},${total.toFixed(2)}\n`;
}

function main(path: string | undefined): number {
  if (path === undefined) {
    console.error("usage: late-fees <invoices.csv>");
    return 1;
  }
  let csv: string;
  try {
    // latin1 maps each byte to one character, so ids in any encoding pass through unchanged.
    csv = readFileSync(path, "latin1");
  } catch (error) {
    console.error(`late-fees: ${error instanceof Error ? error.message : error}`);
    return 2;
  }
  process.stdout.write(Buffer.from(lateFees(csv), "latin1"));
  return 0;
}

if (import.meta.main) {
  process.exitCode = main(process.argv[2]);
}
