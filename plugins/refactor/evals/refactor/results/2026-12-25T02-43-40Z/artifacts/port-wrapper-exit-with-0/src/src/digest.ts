import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

// Two decimals as printf("%.2f") writes them: an exact half cent goes to the
// even cent, where toFixed alone would round it away from zero.
const money = (amount: number) => {
  const halfCent = Number.isInteger(amount * 8) && !Number.isInteger(amount * 4);
  if (!halfCent) return amount.toFixed(2);
  const below = Math.floor(amount * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
};

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
// latin1 maps each byte to one character, so categories in any encoding come
// out byte for byte and sort in byte order.
let text: string;
try {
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
  .map(([category, total]) => ({ category, shown: money(total) }))
  .toSorted((a, b) => Number(b.shown) - Number(a.shown) || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
for (const row of rows) process.stdout.write(Buffer.from(`${row.shown} ${row.category}\n`, "latin1"));
process.stdout.write(`entries ${entries}\n`);
if (text === "") process.exitCode = 1;
