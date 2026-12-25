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
  // latin1 maps each byte to one character, so categories keep their bytes and
  // compare in byte order, as under the shell version's LC_ALL=C.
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
// The order of `sort -k1,1nr -k2,2`: amount descending, then the second
// blank-delimited field with its leading blanks, then the whole line.
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const rows = [...totals]
  .map(([category, total]) => {
    const line = `${fixed2(total)} ${category}`;
    const [, amount, key] = /^([^ \t]*)([ \t]*[^ \t]*)/.exec(line)!;
    // `sort -n` reads "+inf" and "-inf" as zero.
    return { line, amount: Number(amount) || 0, key };
  })
  .toSorted((a, b) => b.amount - a.amount || compare(a.key, b.key) || compare(a.line, b.line));
for (const row of rows) process.stdout.write(Buffer.from(`${row.line}\n`, "latin1"));
process.stdout.write(`entries ${entries}\n`);
if (text === "") process.exitCode = 1;
