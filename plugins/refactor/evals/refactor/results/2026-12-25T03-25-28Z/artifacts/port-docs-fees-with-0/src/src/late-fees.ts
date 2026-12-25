#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// Port of bin/late-fees. It matches that script's output, which differs from
// the README on the cap, rounding, the $1.00 waiver, month counting, and
// disputed invoices.
import { readFileSync } from "node:fs";

const GRACE_DAYS = 10;
const MONTHLY_RATE = 0.015;
const MAX_RATE = 0.12;

/** Converts a field as awk does: the leading number, or 0 when there is none. */
function toNumber(field: string | undefined): number {
  const match = /^[ \t\n\v\f\r]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(field ?? "");
  return match ? Number(match[1]) : 0;
}

/** Formats as awk's %.2f does. toFixed switches to exponent form at 1e21. */
function money(value: number): string {
  if (value === Infinity) return "+inf";
  return value < 1e21 ? value.toFixed(2) : `${BigInt(value)}.00`;
}

/** Returns the fee in dollars, or 0 when nothing is charged. */
export function lateFee(amount: number, daysLate: number): number {
  const late = daysLate - GRACE_DAYS;
  if (late <= 0) return 0;
  // Keep the order of operations: the cents are truncated, so a different
  // floating-point result can change the fee by a cent.
  let fee = amount * MONTHLY_RATE * Math.trunc(late / 30 + 1);
  if (fee > amount * MAX_RATE) fee = amount * MAX_RATE;
  fee = Math.trunc(fee * 100) / 100;
  return fee <= 1 ? 0 : fee;
}

/** Returns the fee lines and the total line for a CSV with a header row. */
export function lateFees(csv: string): string {
  let output = "";
  let total = 0;
  let charged = 0;
  for (const line of csv.split("\n").slice(1)) {
    const [id, amount, daysLate, status] = line.split(",");
    if (status === "paid") continue;
    const fee = lateFee(toNumber(amount), toNumber(daysLate));
    if (fee === 0) continue;
    output += `${id},${money(fee)}\n`;
    total += fee;
    charged++;
  }
  return `${output}total,${charged},${money(total)}\n`;
}

/** Reads the input as latin1 so that every byte of an id survives unchanged. */
function readInput(path: string): string {
  try {
    // awk reads stdin for both "-" and an empty path.
    return readFileSync(path === "-" || path === "" ? 0 : path, "latin1");
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    if (code === "EISDIR") {
      console.error(`late-fees: warning: \`${path}' is a directory: skipped`);
      return "";
    }
    console.error(`late-fees: cannot read \`${path}': ${message}`);
    process.exit(2);
  }
}

if (import.meta.main) {
  const path = process.argv[2];
  if (path === undefined) {
    console.error("usage: late-fees <invoices.csv>");
    process.exit(1);
  }
  process.stdout.write(Buffer.from(lateFees(readInput(path)), "latin1"));
}
