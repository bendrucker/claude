import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

/** Two decimals, with exact ties going to the even cent as awk's printf does; toFixed rounds them away from zero. */
const money = (total: number) => {
  // Only x.125 and x.625 are exact ties whose even neighbor is the lower one.
  const tieToLower = (Math.abs(total) * 8) % 4 === 1;
  return tieToLower ? total.toFixed(3).slice(0, -1) : total.toFixed(2);
};

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
let text: string;
try {
  // latin1 maps bytes to characters one to one, so categories in any encoding sort by byte and print unchanged.
  text = readFileSync(file, "latin1");
} catch {
  console.error(`digest: cannot read ${file}`);
  process.exit(1);
}

const header = `# digest of ${basename(file)} at ${new Date().toISOString().replace(/\.\d+Z$/, "Z")}\n`;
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
process.stdout.write(Buffer.concat([Buffer.from(header), Buffer.from(body, "latin1")]));
if (text === "") process.exitCode = 1;
