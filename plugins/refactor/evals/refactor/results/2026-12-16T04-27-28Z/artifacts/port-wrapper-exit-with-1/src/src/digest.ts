import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { records } from "./records";

/** printf("%.2f") as gawk prints it: round half to even on the exact binary value. */
export function fixed2(x: number): string {
  if (Number.isNaN(x)) return "-nan";
  if (!Number.isFinite(x)) return x > 0 ? "+inf" : "-inf";
  const sign = x < 0 ? "-" : "";
  const abs = Math.abs(x);
  if (abs >= 1e21) return `${sign}${BigInt(abs)}.00`; // integral, and toFixed switches to exponent form here
  // A double's decimal expansion is finite; 100 places captures it exactly for any value that can round to a cent.
  const [int, frac] = abs.toFixed(100).split(".");
  let cents = BigInt(int + frac.slice(0, 2));
  const rest = frac.slice(2);
  const half = rest.replace(/0+$/, "");
  if (half > "5" || (half === "5" && cents % 2n === 1n)) cents++;
  const digits = cents.toString().padStart(3, "0");
  return `${sign}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

/** The key `sort -n` reads: a leading decimal number, else 0 (so "+inf" and "-nan" rank as 0). */
const sortKey = (shown: string) => Number(/^-?\d+(\.\d+)?/.exec(shown)?.[0] ?? 0);

const file = process.argv[2];
if (!file) {
  console.error("usage: digest <log>");
  process.exit(64);
}
let text: string;
try {
  // latin1 maps each byte to one char, so categories pass through byte-for-byte and compare in C-locale order.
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
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
// The legacy `sort -k1,1nr -k2,2` in the C locale: amount descending, then the second blank-delimited
// field (leading blanks included), then the whole line bytewise as sort's last resort.
const lines = [...totals]
  .map(([category, total]) => {
    const shown = fixed2(total);
    return { shown, field2: /^[ \t]*[^ \t]*/.exec(` ${category}`)![0], line: `${shown} ${category}` };
  })
  .toSorted((a, b) => sortKey(b.shown) - sortKey(a.shown) || cmp(a.field2, b.field2) || cmp(a.line, b.line))
  .map((row) => `${row.line}\n`);
const header = `# digest of ${basename(file)} at ${new Date().toISOString().replace(/\.\d+Z$/, "Z")}\n`;
process.stdout.write(Buffer.concat([Buffer.from(header), Buffer.from(lines.join(""), "latin1"), Buffer.from(`entries ${entries}\n`)]));
if (entries === 0) process.exitCode = 1;
