import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
// latin1 maps each byte to one character, so categories in any encoding stay
// distinct, sort by byte, and are written back unchanged.
let text: string;
try {
  text = readFileSync(file, "latin1");
} catch {
  console.error(`digest: cannot read ${file}`);
  process.exit(1);
}

/** Two decimals like C's `%.2f`: an exact tie rounds to the even digit, where toFixed rounds away from zero. */
function money(total: number): string {
  // The only exact ties are odd multiples of 1/8; .125 and .625 round toward zero.
  return (Math.abs(total) * 8) % 4 === 1 ? total.toFixed(3).slice(0, -1) : total.toFixed(2);
}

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

process.stdout.write(`# digest of ${basename(file)} at ${new Date().toISOString().replace(/\.\d+Z$/, "Z")}\n`);
process.stdout.write(Buffer.from(`${body.join("\n")}\n`, "latin1"));
if (text === "") process.exitCode = 1;
