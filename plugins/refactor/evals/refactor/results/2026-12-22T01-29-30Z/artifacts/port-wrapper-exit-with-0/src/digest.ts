import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

/** Format like printf's `%.2f`: exact halves round to even, never an exponent. */
const fixed2 = (total: number) => {
  if (Math.abs(total) >= 1e21) return `${BigInt(total)}.00`;
  // Only odd multiples of 1/8 sit exactly between two cents; toFixed rounds
  // those away from zero.
  const isHalfCent = Math.abs(total * 8) % 2 === 1;
  const cents = Math.trunc(total * 100);
  return (isHalfCent && cents % 2 === 0 ? cents / 100 : total).toFixed(2);
};

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
let text: string;
try {
  // One character per byte, so categories sort bytewise and print unchanged
  // whatever the log's encoding.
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
  .map(([category, total]) => ({ category, shown: fixed2(total) }))
  .toSorted((a, b) => Number(b.shown) - Number(a.shown) || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
const lines = [...rows.map((row) => `${row.shown} ${row.category}`), `entries ${entries}`];
process.stdout.write(Buffer.from(`${lines.join("\n")}\n`, "latin1"));
if (text === "") process.exitCode = 1;
