import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

/** Format like printf "%.2f": an exact half cent rounds to even, where toFixed rounds it away from zero. */
const cents = (total: number) => {
  // Only odd multiples of 1/8 are exact half cents in binary; of those, .125 and .625 round down.
  const roundsDown = Math.abs(total * 8) % 4 === 1;
  return roundsDown ? total.toFixed(3).slice(0, -1) : total.toFixed(2);
};

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
let text: string;
try {
  // latin1 maps each byte to one character, so categories in any encoding
  // group, sort, and print by their bytes.
  text = readFileSync(file, "latin1");
} catch {
  console.error(`digest: cannot read ${file}`);
  process.exit(1);
}

const totals = new Map<string, number>();
let entries = 0;
for (const entry of records(text)) {
  totals.set(entry.category, (totals.get(entry.category) ?? 0) + entry.amount);
  entries++;
}
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
// The order of `sort -k1,1nr -k2,2`: the amount, the category's first word, then the whole line.
const rows = [...totals]
  .map(([category, total]) => {
    const shown = cents(total);
    return { amount: Number(shown), word: category.match(/^[ \t]*[^ \t]*/)![0], line: `${shown} ${category}` };
  })
  .toSorted((a, b) => b.amount - a.amount || compare(a.word, b.word) || compare(a.line, b.line));
const body = [...rows.map((row) => row.line), `entries ${entries}`, ""].join("\n");

console.log(`# digest of ${basename(file)} at ${new Date().toISOString().replace(/\.\d+Z$/, "Z")}`);
process.stdout.write(Buffer.from(body, "latin1"));
if (text === "") process.exitCode = 1;
