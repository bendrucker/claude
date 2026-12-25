import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
// latin1 maps each byte to one character, so categories sort and print bytewise
// whatever the log's encoding.
let text: string;
try {
  text = readFileSync(file, "latin1");
} catch {
  console.error(`digest: cannot read ${file}`);
  process.exit(1);
}

/** Format like C's `%.2f`: exact ties round to even, and large values keep every digit. */
const money = (total: number) => {
  const size = Math.abs(total);
  if (size >= 1e21) return `${BigInt(total)}.00`;
  // The exact ties are the odd eighths. toFixed rounds them away from zero,
  // which is odd for .125 and .625, so those two truncate instead.
  return (size * 8) % 4 === 1 ? total.toFixed(3).slice(0, -1) : total.toFixed(2);
};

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
const body = [...rows.map((row) => `${row.shown} ${row.category}`), `entries ${entries}`];
process.stdout.write(Buffer.from(`${body.join("\n")}\n`, "latin1"));
if (text === "") process.exitCode = 1;
