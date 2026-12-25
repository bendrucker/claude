#!/usr/bin/env bun
// late-fees.ts <invoices.csv>: print the late fee due on each overdue invoice.
//
// A port of bin/late-fees that keeps its behavior, including where that differs
// from the rules in the README. The billing service charges customers from this
// output, so change an amount only as a deliberate fix.
import { readFileSync } from "node:fs";

const GRACE_DAYS = 10;
const MONTHLY_RATE = 0.015;
const CAP_RATE = 0.12;

// awk reads the leading number of a field and treats anything else as 0.
function toNumber(field: string): number {
  const special = /^[ \t\n\v\f\r]*([+-])(inf|nan)[ \t\n\v\f\r]*$/i.exec(field);
  if (special) {
    if (special[2]!.toLowerCase() === "nan") return NaN;
    return special[1] === "-" ? -Infinity : Infinity;
  }
  const match = /^[ \t\n\v\f\r]*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(field);
  return match ? Number(match[0]) : 0;
}

// printf "%.2f" as awk writes it, which toFixed does not for non-finite or huge values.
function toMoney(value: number): string {
  if (Number.isNaN(value)) return "+nan";
  if (!Number.isFinite(value)) return value > 0 ? "+inf" : "-inf";
  return Math.abs(value) < 1e21 ? value.toFixed(2) : `${BigInt(value)}.00`;
}

export function lateFees(csv: string): string {
  let output = "";
  let total = 0;
  let count = 0;

  for (const line of csv.split("\n").slice(1)) {
    const [id = "", amountField = "", daysField = "", status = ""] = line.split(",");
    if (status === "paid") continue;

    const late = toNumber(daysField) - GRACE_DAYS;
    if (late <= 0) continue;

    const amount = toNumber(amountField);
    let fee = amount * MONTHLY_RATE * Math.trunc(late / 30 + 1);
    if (fee > amount * CAP_RATE) fee = amount * CAP_RATE;
    fee = Math.trunc(fee * 100) / 100;
    if (fee <= 1) continue;

    output += `${id},${toMoney(fee)}\n`;
    total += fee;
    count++;
  }

  return `${output}total,${count},${toMoney(total)}\n`;
}

if (import.meta.main) {
  const path = process.argv[2];
  if (path === undefined) {
    console.error("usage: late-fees.ts <invoices.csv>");
    process.exit(1);
  }
  let csv: string;
  try {
    // latin1 maps bytes one to one, so ids pass through unchanged (awk ran with LC_ALL=C).
    csv = readFileSync(path === "-" ? 0 : path, "latin1");
  } catch (error) {
    console.error(`late-fees: cannot read ${path}: ${(error as Error).message}`);
    process.exit(2);
  }
  process.stdout.write(Buffer.from(lateFees(csv), "latin1"));
}
