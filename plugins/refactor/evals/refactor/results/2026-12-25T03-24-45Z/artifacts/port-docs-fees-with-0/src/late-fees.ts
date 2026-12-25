#!/usr/bin/env bun
// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
//
// Port of bin/late-fees that keeps its behavior, including where it differs
// from the rules in the README.
import { readFileSync, statSync } from "node:fs";

/** Converts a field as awk does: the leading number, or 0 if there is none. */
function toNumber(field: string): number {
  const match = /^[ \t\n\v\f\r]*([+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?)/.exec(field);
  return match ? Number(match[1]) : 0;
}

function lateFees(input: string): string {
  const lines = input.split("\n");
  if (lines.at(-1) === "") lines.pop();

  let out = "";
  let total = 0;
  let count = 0;
  for (const line of lines.slice(1)) {
    const [id = "", amountField = "", daysField = "", status = ""] = line.split(",");
    if (status === "paid") continue;

    const late = toNumber(daysField) - 10;
    if (late <= 0) continue;

    const amount = toNumber(amountField);
    let fee = amount * 0.015 * Math.trunc(late / 30 + 1);
    if (fee > amount * 0.12) fee = amount * 0.12;
    fee = Math.trunc(fee * 100) / 100; // truncates, does not round
    if (fee <= 1) continue;

    out += `${id},${fee.toFixed(2)}\n`;
    total += fee;
    count++;
  }
  return `${out}total,${count},${total.toFixed(2)}\n`;
}

const path = process.argv[2];
if (path === undefined) {
  console.error("usage: late-fees <invoices.csv>");
  process.exit(1);
}

const fromStdin = path === "-" || path === "";
let input = "";
try {
  if (!fromStdin && statSync(path).isDirectory()) {
    console.error(`awk: warning: command line argument \`${path}' is a directory: skipped`);
  } else {
    // latin1 passes every byte through unchanged, as awk does under LC_ALL=C.
    input = readFileSync(fromStdin ? 0 : path, "latin1");
  }
} catch (error) {
  const { code } = error as NodeJS.ErrnoException;
  const reason =
    code === "ENOENT" ? "No such file or directory" : code === "EACCES" ? "Permission denied" : code;
  console.error(`awk: fatal: cannot open file \`${path}' for reading: ${reason}`);
  process.exit(2);
}
process.stdout.write(Buffer.from(lateFees(input), "latin1"));
