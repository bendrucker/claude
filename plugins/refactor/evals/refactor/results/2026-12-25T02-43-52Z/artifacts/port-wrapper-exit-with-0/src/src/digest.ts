import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

/** Format like C's `printf("%.2f")`, which `toFixed` differs from on exact ties and from 1e21 up. */
function money(value: number): string {
  if (Math.abs(value) >= 1e21) return `${BigInt(value)}.00`;
  // A double lies exactly halfway between two cents only if it is an odd number of eighths.
  const eighths = value * 8;
  if (!Number.isInteger(eighths) || eighths % 2 === 0) return value.toFixed(2);
  let cents = (BigInt(eighths) * 25n) / 2n; // truncates toward zero
  if (cents % 2n !== 0n) cents += value < 0 ? -1n : 1n; // round half to even
  const digits = String(cents < 0n ? -cents : cents).padStart(3, "0");
  return `${value < 0 ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
let text: string;
try {
  // One character per byte, so categories in any encoding stay distinct and sort by byte.
  text = readFileSync(file, "latin1");
} catch {
  console.error(`digest: cannot read ${file}`);
  process.exit(1);
}

console.log(`# digest of ${basename(file)} at ${new Date().toISOString().replace(/\.\d+Z$/, "Z")}`);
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
console.log(`entries ${entries}`);
if (text === "") process.exitCode = 1;
