#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// Port of bin/late-fees, matching its behavior, including where it differs from
// the README. See port-ledger.md before changing any rule.
import { readFileSync } from "node:fs";

const GRACE_DAYS = 10;
const MONTHLY_RATE = 0.015;
const CAP_RATE = 0.12;

// awk reads the longest numeric prefix of a field, and 0 when there is none.
function toNumber(field = ""): number {
  const text = field.replace(/^[ \t\n\v\f\r]+/, "");
  const special = /^([+-])(inf|nan)(?![a-z0-9])/i.exec(text);
  if (special) {
    if (special[2]!.toLowerCase() === "nan") return NaN;
    return special[1] === "-" ? -Infinity : Infinity;
  }
  const prefix = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(text);
  return prefix ? Number(prefix[0]) : 0;
}

// printf "%.2f"
function money(value: number): string {
  if (Number.isNaN(value)) return "+nan";
  if (!Number.isFinite(value)) return value > 0 ? "+inf" : "-inf";
  // toFixed switches to exponential notation from 1e21.
  return Math.abs(value) < 1e21 ? value.toFixed(2) : `${BigInt(value)}.00`;
}

function lateFees(csv: string): string {
  const rows = csv.split("\n");
  if (rows.at(-1) === "") rows.pop();

  let out = "";
  let total = 0;
  let count = 0;
  for (const row of rows.slice(1)) {
    const [id = "", amountField, daysField, status] = row.split(",");
    if (status === "paid") continue;

    const late = toNumber(daysField) - GRACE_DAYS;
    if (late <= 0) continue;

    const amount = toNumber(amountField);
    let fee = amount * MONTHLY_RATE * Math.trunc(late / 30 + 1);
    if (fee > amount * CAP_RATE) fee = amount * CAP_RATE;
    fee = Math.trunc(fee * 100) / 100;
    if (fee <= 1) continue;

    out += `${id},${money(fee)}\n`;
    total += fee;
    count++;
  }
  return `${out}total,${count},${money(total)}\n`;
}

// latin1 maps each byte to one character, so ids pass through unchanged.
function read(path: string): string {
  try {
    return readFileSync(path === "-" || path === "" ? 0 : path, "latin1");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EISDIR") throw error;
    console.error(`late-fees: warning: \`${path}' is a directory: skipped`);
    return "";
  }
}

const path = process.argv[2];
if (path === undefined) {
  console.error("usage: late-fees <invoices.csv>");
  process.exitCode = 1;
} else {
  try {
    process.stdout.write(Buffer.from(lateFees(read(path)), "latin1"));
  } catch (error) {
    console.error(`late-fees: fatal: ${(error as Error).message}`);
    process.exitCode = 2;
  }
}
