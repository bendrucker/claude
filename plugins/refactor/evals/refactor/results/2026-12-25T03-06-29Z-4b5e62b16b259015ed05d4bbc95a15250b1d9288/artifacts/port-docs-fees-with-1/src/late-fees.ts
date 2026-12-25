#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// A behavior-for-behavior port of bin/late-fees. Where the script and the
// README rules differ, this follows the script.
import { readFileSync, statSync } from "node:fs";

const GRACE_DAYS = 10;
const MONTHLY_RATE = 0.015;
const CAP_RATE = 0.12; // the README says 15%
const WAIVE_AT_OR_BELOW = 1; // the README says under $1.00

// awk's string-to-number rule: the leading decimal number, otherwise 0.
// Infinity and NaN are recognized only when signed, and hex not at all.
function toNumber(field: string): number {
  const text = field.replace(/^[ \t\n\v\f\r]+/, "");
  const decimal = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(text);
  if (decimal) return Number(decimal[0]);
  const special = /^([+-])(inf|nan)(?![a-z0-9_])/i.exec(text);
  if (!special) return 0;
  if (special[2].toLowerCase() === "nan") return NaN;
  return special[1] === "-" ? -Infinity : Infinity;
}

// printf "%.2f". toFixed switches to exponent notation from 1e21.
function money(value: number): string {
  if (value === Infinity) return "+inf";
  if (Number.isNaN(value)) return "+nan";
  return value < 1e21 ? value.toFixed(2) : `${BigInt(value)}.00`;
}

function lateFees(csv: string): string {
  const lines = csv.split("\n");
  if (lines.at(-1) === "") lines.pop();

  let output = "";
  let total = 0;
  let count = 0;
  for (const line of lines.slice(1)) {
    const [id = "", amountField = "", daysField = "", status = ""] = line.split(",");
    if (status === "paid") continue; // the README also exempts "disputed"
    const late = toNumber(daysField) - GRACE_DAYS;
    if (late <= 0) continue;
    const amount = toNumber(amountField);
    let fee = amount * MONTHLY_RATE * Math.trunc(late / 30 + 1);
    if (fee > amount * CAP_RATE) fee = amount * CAP_RATE;
    fee = Math.trunc(fee * 100) / 100; // the README says round to nearest
    if (fee <= WAIVE_AT_OR_BELOW) continue;
    output += `${id},${money(fee)}\n`;
    total += fee;
    count++;
  }
  return `${output}total,${count},${money(total)}\n`;
}

const path = process.argv[2];
if (path === undefined) {
  console.error("usage: late-fees <invoices.csv>");
  process.exit(1);
}

// latin1 maps bytes one to one, so ids pass through unchanged, as under LC_ALL=C.
let csv = "";
try {
  // Like awk, "-", "" or a name=value argument reads stdin, and a directory is
  // skipped with a warning.
  if (path === "-" || path === "" || /^[A-Za-z_]\w*=/.test(path)) {
    csv = readFileSync(0, "latin1");
  } else if (statSync(path).isDirectory()) {
    console.error(`late-fees: warning: \`${path}' is a directory: skipped`);
  } else {
    csv = readFileSync(path, "latin1");
  }
} catch (error) {
  console.error(`late-fees: cannot open \`${path}': ${(error as Error).message}`);
  process.exit(2);
}
process.stdout.write(Buffer.from(lateFees(csv), "latin1"));
