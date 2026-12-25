#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// A behavior-for-behavior port of bin/late-fees. Where the script and the README
// rules disagree, this follows the script.
import { readFileSync } from "node:fs";

// awk reads a field as its leading decimal number, or 0 if it has none. A field
// that is exactly +inf or -inf is infinity. (awk also reads +nan and -nan; this
// does not.)
function toNumber(field: string): number {
  const infinity = /^[ \t\n\v\f\r]*([+-])inf[ \t\n\v\f\r]*$/i.exec(field);
  if (infinity) return infinity[1] === "-" ? -Infinity : Infinity;
  const match = /^[ \t\n\v\f\r]*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/.exec(field);
  return match ? Number(match[1]) : 0;
}

// awk's "%.2f". toFixed switches to exponents at 1e21 and spells out Infinity.
function money(value: number): string {
  if (Number.isNaN(value)) return "-nan"; // 0 * infinity
  if (!Number.isFinite(value)) return value > 0 ? "+inf" : "-inf";
  return Math.abs(value) < 1e21 ? value.toFixed(2) : `${BigInt(value)}.00`;
}

const path = process.argv[2];
if (path === undefined) {
  console.error("usage: late-fees <invoices.csv>");
  process.exit(1);
}

// latin1 maps bytes one to one, so ids pass through unchanged in any encoding.
let input: string;
try {
  input = readFileSync(path === "-" ? 0 : path, "latin1");
} catch (error) {
  console.error(`late-fees: cannot read ${path}: ${(error as Error).message}`);
  // awk skips a directory with a warning and still prints a zero total.
  if ((error as NodeJS.ErrnoException).code !== "EISDIR") process.exit(2);
  input = "";
}

const lines = input.split("\n");
if (lines.at(-1) === "") lines.pop();

let output = "";
let total = 0;
let count = 0;
for (const line of lines.slice(1)) {
  const [id = "", amountField = "", daysField = "", status = ""] = line.split(",");
  if (status === "paid") continue;

  const late = toNumber(daysField) - 10;
  if (late <= 0) continue;

  const amount = toNumber(amountField);
  let fee = amount * 0.015 * Math.trunc(late / 30 + 1);
  if (fee > amount * 0.12) fee = amount * 0.12; // cap: 12%
  fee = Math.trunc(fee * 100) / 100; // truncated to the cent, not rounded
  if (fee <= 1) continue; // exactly 1.00 is waived too

  output += `${id},${money(fee)}\n`;
  total += fee;
  count++;
}

process.stdout.write(Buffer.from(`${output}total,${count},${money(total)}\n`, "latin1"));
