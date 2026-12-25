import { readFileSync, statSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

// Format like printf("%.2f"), which rounds an exact binary tie to even and
// never switches to exponent notation. toFixed does neither.
const money = (value: number) => {
  if (Number.isFinite(value) && Math.abs(value) >= 1e21) return `${BigInt(value)}.00`;
  const tie = Number.isInteger(value * 8) && !Number.isInteger(value * 4);
  if (!tie) return value.toFixed(2);
  const below = Math.floor(value * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
};

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
// latin1 maps each byte to one character, so category names pass through
// unchanged and compare in byte order, whatever their encoding.
let text = "";
let empty = false;
try {
  // A directory is readable but holds no entries.
  if (!statSync(file).isDirectory()) {
    text = readFileSync(file, "latin1");
    empty = text === "";
  }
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
  .map(([category, total]) => ({ category, shown: money(total) }))
  .toSorted((a, b) => Number(b.shown) - Number(a.shown) || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
const body = [...rows.map((row) => `${row.shown} ${row.category}`), `entries ${entries}`, ""].join("\n");
process.stdout.write(Buffer.from(body, "latin1"));
if (empty) process.exitCode = 1;
