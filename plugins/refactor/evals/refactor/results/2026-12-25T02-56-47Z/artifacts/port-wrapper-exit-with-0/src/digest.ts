import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

/** Format like printf's %.2f: an exact tie rounds to the even digit, where toFixed rounds away from zero. */
function money(amount: number): string {
  // Only an odd number of eighths sits exactly halfway between two cents.
  if (Number.isInteger(amount * 8) && !Number.isInteger(amount * 4)) {
    const truncated = amount.toFixed(3).slice(0, -1);
    if (Number(truncated.at(-1)) % 2 === 0) return truncated;
  }
  return amount.toFixed(2);
}

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
let text: string;
try {
  // One character per byte, so categories sort bytewise and print back unchanged in any encoding.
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
const rows = [...totals]
  .map(([category, total]) => ({ category, shown: money(total) }))
  .toSorted((a, b) => Number(b.shown) - Number(a.shown) || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));

const header = `# digest of ${basename(file)} at ${new Date().toISOString().replace(/\.\d+Z$/, "Z")}\n`;
const body = [...rows.map((row) => `${row.shown} ${row.category}`), `entries ${entries}`, ""].join("\n");
process.stdout.write(Buffer.concat([Buffer.from(header), Buffer.from(body, "latin1")]));
if (text === "") process.exitCode = 1;
