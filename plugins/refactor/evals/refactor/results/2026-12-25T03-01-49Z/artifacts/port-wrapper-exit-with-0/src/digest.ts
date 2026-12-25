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
  // latin1 keeps one character per byte, so categories are written back
  // unaltered and compare in byte order.
  text = readFileSync(file, "latin1");
} catch {
  console.error(`digest: cannot read ${file}`);
  process.exit(1);
}

/** Format like C's `%.2f`: an exact half rounds to even, where `toFixed` rounds it away from zero. */
function money(amount: number): string {
  if (Number.isFinite(amount) && Math.abs(amount) >= 1e21) return `${BigInt(amount)}.00`;
  const cents = Math.trunc(amount * 100);
  const half = Number.isInteger(amount * 8) && !Number.isInteger(amount * 4);
  return (half && cents % 2 === 0 ? cents / 100 : amount).toFixed(2);
}

const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const totals = new Map<string, number>();
let entries = 0;
for (const entry of records(text)) {
  totals.set(entry.category, (totals.get(entry.category) ?? 0) + entry.amount);
  entries++;
}
// The order of `sort -k1,1nr -k2,2`: amount descending, then the category's
// first word, then the whole line.
const rows = [...totals]
  .map(([category, total]) => {
    const shown = money(total);
    return { shown, word: /^[ \t]*[^ \t]*/.exec(` ${category}`)![0], line: `${shown} ${category}` };
  })
  .toSorted((a, b) => Number(b.shown) - Number(a.shown) || order(a.word, b.word) || order(a.line, b.line));

const header = `# digest of ${basename(file)} at ${new Date().toISOString().replace(/\.\d+Z$/, "Z")}\n`;
const body = [...rows.map((row) => row.line), `entries ${entries}`, ""].join("\n");
process.stdout.write(Buffer.concat([Buffer.from(header), Buffer.from(body, "latin1")]));
if (text === "") process.exitCode = 1;
