// late-fees <invoices.csv>: print the late fee due on each overdue invoice.
// Behaves like bin/late-fees, including where that differs from the README.
import { readFileSync } from "node:fs";

// awk's string-to-number: the longest numeric prefix, else 0. Infinity and NaN
// are recognized only when signed and standing alone.
function toNumber(field: string): number {
  const text = field.replace(/^[ \t\n\v\f\r]+/, "");
  const special = /^([+-])(inf|nan)(?=[ \t\n\v\f\r]*$)/i.exec(text);
  if (special) {
    if (special[2]!.toLowerCase() === "nan") return NaN;
    return special[1] === "-" ? -Infinity : Infinity;
  }
  const numeric = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(text);
  return numeric ? Number(numeric[0]) : 0;
}

// printf "%.2f"
function money(value: number): string {
  if (Number.isNaN(value)) return "+nan";
  if (!Number.isFinite(value)) return value > 0 ? "+inf" : "-inf";
  // toFixed switches to exponent notation at 1e21, where every double is an integer.
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.00`;
  return value.toFixed(2);
}

function lateFees(csv: string): string {
  let out = "";
  let total = 0;
  let count = 0;
  for (const line of csv.split("\n").slice(1)) {
    const [id = "", amount = "", daysLate = "", status = ""] = line.split(",");
    if (status === "paid") continue;
    const late = toNumber(daysLate) - 10;
    if (late <= 0) continue;
    const principal = toNumber(amount);
    let fee = principal * 0.015 * Math.trunc(late / 30 + 1);
    if (fee > principal * 0.12) fee = principal * 0.12;
    fee = Math.trunc(fee * 100) / 100;
    if (fee <= 1) continue;
    out += `${id},${money(fee)}\n`;
    total += fee;
    count++;
  }
  return `${out}total,${count},${money(total)}\n`;
}

const path = process.argv[2];
if (path === undefined) {
  console.error("usage: late-fees <invoices.csv>");
  process.exit(1);
}

let csv = "";
try {
  // latin1 maps bytes one to one, so ids pass through unchanged in any encoding.
  csv = readFileSync(path === "-" || path === "" ? 0 : path, "latin1");
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  console.error(`late-fees: ${message}`);
  // awk skips a directory with a warning and still prints a total.
  if (code !== "EISDIR") process.exit(2);
}
process.stdout.write(Buffer.from(lateFees(csv), "latin1"));
