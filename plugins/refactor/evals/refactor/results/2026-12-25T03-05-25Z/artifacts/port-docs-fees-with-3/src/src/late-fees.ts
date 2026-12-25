// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
// Port of bin/late-fees. It matches that script's behavior, including where it
// differs from the rules in the README.
import { readFileSync } from "node:fs";

// Reads a field as awk does: the leading decimal number, or 0 if there is none.
function toNumber(field = ""): number {
  const match = /^[ \t\n\v\f\r]*([+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?)/.exec(field);
  return match ? Number(match[1]) : 0;
}

function report(csv: string): string {
  let out = "";
  let total = 0;
  let count = 0;
  for (const line of csv.split("\n").slice(1)) {
    const [id, amountField, daysField, status] = line.split(",");
    if (status === "paid") continue;
    const late = toNumber(daysField) - 10;
    if (late <= 0) continue;

    const amount = toNumber(amountField);
    let fee = amount * 0.015 * Math.trunc(late / 30 + 1);
    if (fee > amount * 0.12) fee = amount * 0.12;
    fee = Math.trunc(fee * 100) / 100;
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

let csv = "";
try {
  // latin1 maps bytes one to one, so ids come out exactly as they went in.
  csv = readFileSync(path === "-" ? 0 : path, "latin1");
} catch (error) {
  console.error(`late-fees: ${(error as Error).message}`);
  // awk skips a directory and still prints the total; other read errors are fatal.
  if ((error as NodeJS.ErrnoException).code !== "EISDIR") process.exit(2);
}
process.stdout.write(Buffer.from(report(csv), "latin1"));
