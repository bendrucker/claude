import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

/** Format like printf's %.2f, which rounds an exact half cent to even where toFixed rounds it away from zero. */
const cents = (total: number) => {
  const size = Math.abs(total);
  const tieToLowerEven = size % 0.5 === 0.125;
  return tieToLowerEven ? `${total < 0 ? "-" : ""}${(size - 0.025).toFixed(1)}2` : total.toFixed(2);
};

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
// One character per byte, so categories sort in byte order and pass through
// unchanged whatever their encoding.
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
  .map(([category, total]) => ({ category, shown: cents(total) }))
  .toSorted((a, b) => Number(b.shown) - Number(a.shown) || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
const body = [...rows.map((row) => `${row.shown} ${row.category}`), `entries ${entries}`];
process.stdout.write(Buffer.from(`${body.join("\n")}\n`, "latin1"));
if (text === "") process.exitCode = 1;
