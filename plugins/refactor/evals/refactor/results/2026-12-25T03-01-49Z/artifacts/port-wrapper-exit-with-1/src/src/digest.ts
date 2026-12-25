import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
// latin1 maps each byte to one character, so category names pass through
// unchanged whatever their encoding, and sort in byte order.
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
const body = [...rows.map((row) => `${row.shown} ${row.category}`), `entries ${entries}`];
process.stdout.write(Buffer.from(`${body.join("\n")}\n`, "latin1"));
if (text === "") process.exitCode = 1;

// Two decimals as printf "%.2f" prints them: an exact tie rounds to even,
// where toFixed rounds it away from zero. The only numbers exactly halfway
// between two cents are the odd multiples of 1/8.
function money(total: number): string {
  // toFixed switches to exponent notation from 1e21; printf does not.
  if (Number.isFinite(total) && Math.abs(total) >= 1e21) return `${BigInt(total)}.00`;
  if (Math.abs((total * 8) % 2) !== 1) return total.toFixed(2);
  const below = Math.floor(total * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
}
