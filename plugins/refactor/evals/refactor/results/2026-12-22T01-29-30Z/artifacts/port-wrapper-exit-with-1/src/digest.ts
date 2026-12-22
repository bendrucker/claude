import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

/** Format like C's `%.2f`: exact ties round to even, and large totals never use an exponent. */
const fixed2 = (n: number) => {
  if (Math.abs(n) >= 1e21) return `${BigInt(n)}.00`;
  // toFixed rounds ties away from zero; x.125 and x.625 are the ties whose even neighbor is below.
  if (Math.abs(n) % 0.5 === 0.125) return n.toFixed(3).slice(0, -1);
  return n.toFixed(2);
};

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
// One character per byte, so categories in any encoding stay distinct, sort by
// byte, and print back unchanged.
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
const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
// The order of `sort -k1,1nr -k2,2`: total, the category's first word, the whole line.
const rows = [...totals]
  .map(([category, total]) => {
    const shown = fixed2(total);
    return { shown, word: /^[ \t]*[^ \t]*/.exec(category)![0], line: `${shown} ${category}` };
  })
  .toSorted((a, b) => Number(b.shown) - Number(a.shown) || order(a.word, b.word) || order(a.line, b.line));
const lines = [...rows.map((row) => row.line), `entries ${entries}`];
process.stdout.write(Buffer.from(`${lines.join("\n")}\n`, "latin1"));
if (text === "") process.exitCode = 1;
