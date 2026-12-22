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
  text = readFileSync(file, "utf8");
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
// printf "%.2f": toFixed switches to exponent notation at 1e21, where every
// double is an integer, so print those through BigInt to get the exact digits.
const fixed2 = (n: number) => (Math.abs(n) < 1e21 ? n.toFixed(2) : `${BigInt(n)}.00`);
const rows = [...totals]
  .map(([category, total]) => ({ category, shown: fixed2(total) }))
  .toSorted((a, b) => Number(b.shown) - Number(a.shown) || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
for (const row of rows) console.log(`${row.shown} ${row.category}`);
console.log(`entries ${entries}`);
if (entries === 0) process.exitCode = 1;
