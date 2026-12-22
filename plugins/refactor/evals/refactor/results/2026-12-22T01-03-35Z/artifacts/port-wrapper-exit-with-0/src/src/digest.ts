import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
let text: string;
try {
  // latin1 maps each byte to one character, so categories in any encoding stay
  // distinct, sort in byte order, and are written back unchanged.
  text = readFileSync(file, "latin1");
} catch {
  console.error(`digest: cannot read ${file}`);
  process.exit(1);
}

/** Two decimals, with an exact half cent rounded to even as printf does. */
function money(value: number): string {
  // The only doubles exactly halfway between two cents are odd eighths.
  if (Math.abs((value * 8) % 2) !== 1) return value.toFixed(2);
  const below = Math.trunc(value * 100);
  const even = below % 2 === 0 ? below : below + Math.sign(value);
  return (even / 100).toFixed(2);
}

console.log(`# digest of ${basename(file)} at ${new Date().toISOString().replace(/\.\d+Z$/, "Z")}`);
const totals = new Map<string, number>();
let entries = 0;
for (const entry of records(text)) {
  totals.set(entry.category, (totals.get(entry.category) ?? 0) + entry.amount);
  entries++;
}
// The order of `sort -k1,1nr -k2,2`: amount descending, then the category's first
// word, then the whole line (which puts "-0.00" ahead of "0.00").
const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const rows = [...totals]
  .map(([category, total]) => {
    const shown = money(total);
    const word = ` ${category}`.match(/^[ \t]*[^ \t]*/)![0];
    return { shown, word, line: `${shown} ${category}` };
  })
  .toSorted((a, b) => Number(b.shown) - Number(a.shown) || order(a.word, b.word) || order(a.line, b.line));
for (const row of rows) process.stdout.write(Buffer.from(`${row.line}\n`, "latin1"));
console.log(`entries ${entries}`);
if (text === "") process.exitCode = 1;
