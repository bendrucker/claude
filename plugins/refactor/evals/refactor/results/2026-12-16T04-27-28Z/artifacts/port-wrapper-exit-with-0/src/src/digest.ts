import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

// Logs are handled as raw bytes (latin1 maps each byte to one code unit), so
// categories in any encoding pass through unchanged and string comparison is
// byte order, as in the C locale the legacy script ran under.
const out = (line: string) => process.stdout.write(Buffer.from(`${line}\n`, "latin1"));

/** printf("%.2f"): exact decimal of the double, ties to even, never exponent form. */
const fixed2 = (value: number): string => {
  const sign = value < 0 || Object.is(value, -0) ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 2 ** 53) return `${sign}${BigInt(abs)}.00`;
  // A double lies exactly halfway between hundredths only when 8x is an odd
  // integer; toFixed rounds those away from zero, printf to even.
  if (Number.isInteger(abs * 8) && (abs * 8) % 2 === 1) {
    const lower = Math.floor(abs * 100);
    const cents = BigInt(lower % 2 === 0 ? lower : lower + 1);
    return `${sign}${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
  }
  return `${sign}${abs.toFixed(2)}`;
};

// sort -k2,2 in the C locale: the second blank-separated field, with its
// leading blanks, then the whole line as the last resort.
const sortKey = (line: string) => /^[ \t]*[^ \t]*([ \t]*[^ \t]*)/.exec(line)![1];
const byBytes = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
let text: string;
try {
  text = readFileSync(file, "latin1");
} catch {
  console.error(`digest: cannot read ${file}`);
  process.exit(1);
}

out(`# digest of ${basename(file)} at ${new Date().toISOString().replace(/\.\d+Z$/, "Z")}`);
const totals = new Map<string, number>();
let entries = 0;
for (const entry of records(text)) {
  totals.set(entry.category, (totals.get(entry.category) ?? 0) + entry.amount);
  entries++;
}
const rows = [...totals]
  .map(([category, total]) => {
    const shown = fixed2(total);
    return { shown, line: `${shown} ${category}` };
  })
  .toSorted((a, b) => Number(b.shown) - Number(a.shown) || byBytes(sortKey(a.line), sortKey(b.line)) || byBytes(a.line, b.line));
for (const row of rows) out(row.line);
out(`entries ${entries}`);
if (entries === 0) process.exitCode = 1;
