import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fixed2 } from "./format";
import { records } from "./records";

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
let text: string;
try {
  // latin1 maps each byte to one character, so categories keep their bytes,
  // UTF-8 or not, and compare in byte order.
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
  .map(([category, total]) => ({ category, shown: fixed2(total) }))
  .toSorted((a, b) => Number(b.shown) - Number(a.shown) || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
for (const row of rows) process.stdout.write(Buffer.from(`${row.shown} ${row.category}\n`, "latin1"));
process.stdout.write(`entries ${entries}\n`);
if (text === "") process.exitCode = 1;
