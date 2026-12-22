import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

// printf("%.2f") rounds exact ties to even; Number#toFixed rounds them up.
function fixed2(n: number): string {
  const s = n.toFixed(2);
  const wide = n.toFixed(60);
  const dot = wide.indexOf(".");
  if (!/^50*$/.test(wide.slice(dot + 3))) return s;
  const down = wide.slice(0, dot + 3);
  return Number(down.slice(-1)) % 2 === 0 ? down : s;
}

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
const rows = [...totals]
  .map(([category, total]) => ({ category, shown: fixed2(total) }))
  .toSorted((a, b) => Number(b.shown) - Number(a.shown) || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
for (const row of rows) console.log(`${row.shown} ${row.category}`);
console.log(`entries ${entries}`);
if (entries === 0) process.exitCode = 1;
