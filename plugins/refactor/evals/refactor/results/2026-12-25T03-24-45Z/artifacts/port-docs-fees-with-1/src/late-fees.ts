#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// Port of bin/late-fees. It keeps that script's behavior, including where it
// differs from the README.

import { readFileSync, statSync } from "node:fs";

const GRACE_DAYS = 10;
const MONTHLY_RATE = 0.015;
const CAP_RATE = 0.12; // the README says 15%
const WAIVE_AT_OR_BELOW = 1; // the README says under $1.00

/** A field as awk reads it in arithmetic: the leading decimal number, else 0. */
function toNumber(field: string): number {
  const text = field.replace(/^[\t\n\v\f\r ]+/, "");
  const special = /^([+-])(inf|nan)[\t\n\v\f\r ]*$/i.exec(text);
  if (special) {
    const value = special[2]?.toLowerCase() === "inf" ? Infinity : NaN;
    return special[1] === "-" ? -value : value;
  }
  const match = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(text);
  return match ? Number(match[0]) : 0;
}

/** awk's printf "%.2f". */
function money(value: number): string {
  if (Number.isNaN(value)) return "+nan";
  if (!Number.isFinite(value)) return value > 0 ? "+inf" : "-inf";
  // toFixed switches to exponent notation at 1e21; doubles this large are whole.
  if (Math.abs(value) >= 2 ** 53) return `${BigInt(value)}.00`;
  return value.toFixed(2);
}

function report(csv: string): string {
  const records = csv.split("\n");
  if (records.at(-1) === "") records.pop();

  const lines: string[] = [];
  let total = 0;
  let count = 0;
  for (const record of records.slice(1)) {
    const [id = "", amountField = "", daysField = "", status = ""] = record.split(",");
    // Only "paid" is exempt; the README also exempts "disputed".
    if (status === "paid") continue;

    const late = toNumber(daysField) - GRACE_DAYS;
    if (late <= 0) continue;

    const amount = toNumber(amountField);
    let fee = amount * MONTHLY_RATE * Math.trunc(late / 30 + 1);
    if (fee > amount * CAP_RATE) fee = amount * CAP_RATE;
    fee = Math.trunc(fee * 100) / 100; // truncated; the README says rounded
    if (fee <= WAIVE_AT_OR_BELOW) continue;

    lines.push(`${id},${money(fee)}`);
    total += fee;
    count++;
  }
  lines.push(`total,${count},${money(total)}`);
  return `${lines.join("\n")}\n`;
}

function fail(message: string, code: number): never {
  process.stderr.write(`${message}\n`);
  process.exit(code);
}

async function read(path: string): Promise<string> {
  // latin1 maps each byte to one character, so ids pass through unchanged.
  try {
    // Like awk, "-" and "" mean stdin.
    if (path === "-" || path === "") {
      return Buffer.from(await Bun.stdin.bytes()).toString("latin1");
    }
    if (statSync(path).isDirectory()) {
      process.stderr.write(`awk: warning: command line argument \`${path}' is a directory: skipped\n`);
      return "";
    }
    return readFileSync(path, "latin1");
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    const reason =
      code === "ENOENT" ? "No such file or directory" : code === "EACCES" ? "Permission denied" : message;
    return fail(`awk: fatal: cannot open file \`${path}' for reading: ${reason}`, 2);
  }
}

const path = process.argv[2];
if (path === undefined) fail("late-fees: $1: unbound variable", 1);
process.stdout.write(Buffer.from(report(await read(path)), "latin1"));
