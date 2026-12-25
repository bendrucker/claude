import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
let text: string;
try {
  // latin1 maps each byte to one character, so category names in any encoding
  // stay distinct, sort by byte value, and are written back unchanged.
  text = readFileSync(file, "latin1");
} catch {
  console.error(`digest: cannot read ${file}`);
  process.exit(1);
}

/** Two decimals as printf "%.2f" rounds them: an exact tie goes to the even digit, where toFixed rounds it away from zero. */
function money(value: number): string {
  const tie = Number.isInteger(value * 8) && !Number.isInteger(value * 4);
  if (!tie) return value.toFixed(2);
  const below = Math.floor(value * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
}

process.stdout.write(`# digest of ${basename(file)} at ${new Date().toISOString().replace(/\.\d+Z$/, "Z")}\n`);
const totals = new Map<string, number>();
let entries = 0;
for (const entry of records(text)) {
  totals.set(entry.category, (totals.get(entry.category) ?? 0) + entry.amount);
  entries++;
}
const rows = [...totals]
  .map(([category, total]) => ({ category, shown: money(total) }))
  .toSorted((a, b) => Number(b.shown) - Number(a.shown) || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
for (const row of rows) process.stdout.write(Buffer.from(`${row.shown} ${row.category}\n`, "latin1"));
process.stdout.write(`entries ${entries}\n`);
// Signed off: an empty log exits 1. A log with lines but no valid entry exits 0.
if (text === "") process.exitCode = 1;
