import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

/** Format like C's `%.2f`, which `toFixed(2)` differs from on exact ties and from 1e21 up. */
const fixed2 = (n: number) => {
  const size = Math.abs(n);
  if (size >= 1e21) return `${BigInt(n)}.00`;
  // The only doubles exactly halfway between two cents end in .125, .375, .625
  // or .875. C rounds those to the even cent, toFixed always away from zero, so
  // the two disagree on .125 and .625.
  const eighths = (size % 1) * 8;
  if (eighths === 1 || eighths === 5) return `${n < 0 ? "-" : ""}${Math.trunc(size)}.${eighths === 1 ? "12" : "62"}`;
  return n.toFixed(2);
};

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
let text: string;
try {
  // One character per byte, so categories in any encoding pass through
  // unchanged and sort in byte order.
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
