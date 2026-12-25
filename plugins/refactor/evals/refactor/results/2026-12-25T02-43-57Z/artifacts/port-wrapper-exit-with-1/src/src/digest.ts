import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

/** Format like C's `%.2f`: exact ties round to even, and large totals keep every digit. */
function money(total: number): string {
  if (Number.isFinite(total) && Math.abs(total) >= 1e21) return `${BigInt(total)}.00`;
  // Only odd multiples of 1/8 sit exactly halfway between two cents.
  if (Math.abs(total * 8) % 2 === 1) {
    const down = total.toFixed(3).slice(0, -1);
    if (Number(down.at(-1)) % 2 === 0) return down;
  }
  return total.toFixed(2);
}

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
// latin1 maps each byte to one character, so categories in any encoding
// group, sort, and print by their original bytes.
let text: string;
try {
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
const lines = [...rows.map((row) => `${row.shown} ${row.category}`), `entries ${entries}`];
process.stdout.write(Buffer.from(`${lines.join("\n")}\n`, "latin1"));
if (text === "") process.exitCode = 1;
