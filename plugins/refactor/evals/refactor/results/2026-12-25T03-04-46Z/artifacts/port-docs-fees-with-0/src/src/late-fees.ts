#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// A behavior-preserving port of bin/late-fees. Where the README and that script
// disagree, this follows the script.
import { readFileSync } from "node:fs";

const GRACE_DAYS = 10;
const DAYS_PER_MONTH = 30;
const MONTHLY_RATE = 0.015;
const MAX_RATE = 0.12;
const WAIVED_UP_TO = 1;

/** Reads a leading number the way awk does: "12abc" is 12, "" and "abc" are 0. */
function toNumber(field = ""): number {
  const match = /^[ \t\n\v\f\r]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(field);
  return match ? Number(match[1]) : 0;
}

/** Formats like printf "%.2f"; toFixed switches to exponents at 1e21. */
function money(value: number): string {
  return value >= 1e21 && Number.isFinite(value) ? `${BigInt(value)}.00` : value.toFixed(2);
}

/** The fee in dollars, cut to whole cents, or 0 when nothing is charged. */
function lateFee(amount: number, daysLate: number): number {
  const late = daysLate - GRACE_DAYS;
  if (late <= 0) return 0;
  const months = Math.trunc(late / DAYS_PER_MONTH + 1);
  const uncapped = amount * MONTHLY_RATE * months;
  const fee = Math.trunc(Math.min(uncapped, amount * MAX_RATE) * 100) / 100;
  return fee <= WAIVED_UP_TO ? 0 : fee;
}

export function report(csv: string): string {
  const lines = csv.split("\n");
  if (lines.at(-1) === "") lines.pop();

  let out = "";
  let total = 0;
  let charged = 0;
  for (const line of lines.slice(1)) {
    const [id = "", amount, daysLate, status] = line.split(",");
    if (status === "paid") continue;
    const fee = lateFee(toNumber(amount), toNumber(daysLate));
    if (fee === 0) continue;
    out += `${id},${money(fee)}\n`;
    total += fee;
    charged++;
  }
  return `${out}total,${charged},${money(total)}\n`;
}

function readInput(path: string): string {
  try {
    // latin1 carries every byte through unchanged, whatever the file's encoding.
    return readFileSync(path === "-" || path === "" ? 0 : path, "latin1");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EISDIR") throw error;
    console.error(`late-fees: warning: ${path} is a directory: skipped`);
    return "";
  }
}

if (import.meta.main) {
  const path = process.argv[2];
  if (path === undefined) {
    console.error("usage: late-fees <invoices.csv>");
    process.exit(1);
  }
  try {
    process.stdout.write(Buffer.from(report(readInput(path)), "latin1"));
  } catch (error) {
    console.error(`late-fees: ${(error as Error).message}`);
    process.exitCode = 2;
  }
}
