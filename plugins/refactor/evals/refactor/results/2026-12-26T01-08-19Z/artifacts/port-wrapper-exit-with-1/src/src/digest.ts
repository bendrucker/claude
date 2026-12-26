import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

/** Format like C's `%.2f`: an exact half cent rounds to even, and large totals keep every digit. */
const money = (total: number) => {
  if (Math.abs(total) >= 1e21) return Number.isFinite(total) ? `${BigInt(total)}.00` : String(total);
  // Only odd eighths are exact half cents. toFixed rounds them away from zero,
  // which is wrong for .125 and .625, so those drop their last digit instead.
  return (Math.abs(total) * 8) % 4 === 1 ? total.toFixed(3).slice(0, -1) : total.toFixed(2);
};

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
// Latin-1 maps each byte to one character, so categories in any encoding stay
// distinct, sort in byte order, and print back unchanged.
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
// Signed-off change from the shell version: an empty log is an error. A log
// that has lines but no valid entries still exits 0.
if (text === "") process.exitCode = 1;
