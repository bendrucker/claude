#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// A port of bin/late-fees that matches its output, including where that script
// differs from the README (see the "matches bin/late-fees" test).
import { readFileSync } from "node:fs";

const GRACE_DAYS = 10;
const DAYS_PER_MONTH = 30;
const MONTHLY_RATE = 0.015;
const CAP_RATE = 0.12;
const WAIVED_UP_TO = 1;

/** Reads a leading number the way awk does: "12 days" is 12, and "" or "n/a" is 0. */
function toNumber(field = ""): number {
  const value = Number.parseFloat(field);
  return Number.isFinite(value) ? value : 0;
}

/** The fee in dollars, or 0 when nothing is charged. */
function lateFee(amount: number, daysLate: number): number {
  const late = daysLate - GRACE_DAYS;
  if (late <= 0) return 0;
  const months = Math.trunc(late / DAYS_PER_MONTH + 1);
  const uncapped = amount * MONTHLY_RATE * months;
  const fee = Math.trunc(Math.min(uncapped, amount * CAP_RATE) * 100) / 100;
  return fee <= WAIVED_UP_TO ? 0 : fee;
}

export function lateFees(csv: string): string {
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
    // latin1 round-trips every byte, so ids in any encoding come out unchanged.
    csv = readFileSync(path === "-" ? 0 : path, "latin1");
  } catch (error) {
    console.error(`late-fees: ${(error as Error).message}`);
    process.exit(2);
  }
  process.stdout.write(Buffer.from(lateFees(csv), "latin1"));
}
