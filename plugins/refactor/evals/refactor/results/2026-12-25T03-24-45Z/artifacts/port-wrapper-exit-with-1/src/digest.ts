import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

/** Format like awk's `%.2f`: exact ties round to even, where toFixed rounds them away from zero. */
function cents(total: number): string {
  // toFixed switches to exponent notation from 1e21.
  if (Math.abs(total) >= 1e21 && Number.isFinite(total)) return `${BigInt(total)}.00`;
  // Only an odd multiple of 1/8 is exactly halfway between two cents.
  if (Number.isInteger(total * 8) && !Number.isInteger(total * 4)) {
    const down = Math.floor(Math.abs(total) * 100);
    return ((Math.sign(total) * (down + (down % 2))) / 100).toFixed(2);
  }
  return total.toFixed(2);
}

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
let text: string;
try {
  // One character per byte, so categories in any encoding stay distinct and sort bytewise.
  text = readFileSync(file, "latin1");
} catch {
  console.error(`digest: cannot read ${file}`);
  process.exit(1);
}

process.stdout.write(`# digest of ${basename(file)} at ${new Date().toISOString().replace(/\.\d+Z$/, "Z")}\n`);
const totals = new Map<string, number>();
let entries = 0;
for (const entry of records(text)) {
  totals.set(entry.category, (totals.get(entry.category) ?? 0) + entry.amount);
  entries++;
}
const rows = [...totals]
  .map(([category, total]) => ({ category, shown: cents(total) }))
  .toSorted((a, b) => Number(b.shown) - Number(a.shown) || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
for (const row of rows) process.stdout.write(Buffer.from(`${row.shown} ${row.category}\n`, "latin1"));
process.stdout.write(`entries ${entries}\n`);
if (text === "") process.exitCode = 1;
