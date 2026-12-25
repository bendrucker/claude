import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

/** C's `printf("%.2f")`: rounds the double's exact binary value, ties to even, never in exponent form. */
function fixed2(value: number): string {
  if (!Number.isFinite(value)) return value > 0 ? "+inf" : value < 0 ? "-inf" : "+nan";
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  const bits = view.getBigUint64(0);
  const exponent = Number((bits >> 52n) & 0x7ffn);
  const fraction = bits & ((1n << 52n) - 1n);
  const mantissa = exponent ? fraction | (1n << 52n) : fraction;
  const shift = (exponent || 1) - 1075;
  const scaled = (mantissa * 100n) << BigInt(Math.max(shift, 0));
  const divisor = 1n << BigInt(Math.max(-shift, 0));
  let cents = scaled / divisor;
  const twice = (scaled % divisor) * 2n;
  if (twice > divisor || (twice === divisor && cents % 2n === 1n)) cents++;
  const digits = cents.toString().padStart(3, "0");
  return `${bits >> 63n ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
// latin1 maps each byte to one character, so category names pass through
// unchanged whatever their encoding, and compare in byte order.
let text = "";
let directory = false;
try {
  text = readFileSync(file, "latin1");
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "EISDIR") {
    console.error(`digest: cannot read ${file}`);
    process.exit(1);
  }
  directory = true;
  console.error(`digest: ${file} is a directory: skipped`);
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
for (const row of rows) process.stdout.write(Buffer.from(`${row.shown} ${row.category}\n`, "latin1"));
console.log(`entries ${entries}`);
// Only a zero-byte log exits 1; a log with no valid entries still exits 0.
if (text === "" && !directory) process.exitCode = 1;
