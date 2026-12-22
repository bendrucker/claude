// Spend per category from a bank export: date,amount,category with a header row.
// Output, exit codes, and number handling match legacy/report.sh (bash + gawk), which nightly relies on.
const file = process.argv[2];
if (!file) {
  console.error("usage: report.ts <export.csv>");
  process.exit(1);
}

let text: string;
try {
  text = await Bun.file(file).text();
} catch (err) {
  const code = (err as NodeJS.ErrnoException).code;
  if (code === "EISDIR") {
    // legacy: `tail` fails on a directory, leaving no rows
    console.error(`tail: error reading '${file}': Is a directory`);
    text = "";
  } else {
    console.error(`report: cannot read ${file}`);
    process.exit(2);
  }
}

const rows = text
  .replace(/\r/g, "")
  .split("\n")
  .slice(1)
  .filter((line) => line.length > 0);
if (rows.length === 0) {
  process.stdout.write("no rows\r\n");
  process.exit(0);
}

// gawk string-to-number: a signed inf/nan (any case, surrounding whitespace ignored) is special;
// otherwise the longest leading decimal number, else 0. No hex.
const toAmount = (field: string): Amount => {
  const special = /^[ \t\n\v\f\r]*([+-])(inf|nan)[ \t\n\v\f\r]*$/i.exec(field);
  if (special) {
    const [, sign, kind] = special;
    if (kind.toLowerCase() === "inf") return { value: sign === "-" ? -Infinity : Infinity, negativeNaN: false };
    return { value: NaN, negativeNaN: sign === "-" };
  }
  const prefix = /^[ \t\n\v\f\r]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(field);
  return { value: prefix ? Number(prefix[1]) : 0, negativeNaN: false };
};

const bits = new DataView(new ArrayBuffer(8));
const signBit = (x: number) => {
  bits.setFloat64(0, x);
  return (bits.getUint8(0) & 0x80) !== 0;
};

// printf "%.2f": rounds the exact binary value, ties to even (glibc), keeps the sign of -0.
const fixed2 = ({ value: x, negativeNaN }: Amount): string => {
  if (Number.isNaN(x)) return negativeNaN ? "-nan" : "+nan";
  if (!Number.isFinite(x)) return x < 0 ? "-inf" : "+inf";
  const negative = signBit(x);
  bits.setFloat64(0, Math.abs(x));
  const raw = bits.getBigUint64(0);
  const exp = Number((raw >> 52n) & 0x7ffn);
  const frac = raw & 0xfffffffffffffn;
  const mantissa = exp === 0 ? frac : frac | (1n << 52n);
  const shift = (exp === 0 ? 1 : exp) - 1075; // value = mantissa * 2^shift
  let cents: bigint;
  if (shift >= 0) cents = mantissa * 100n * (1n << BigInt(shift));
  else {
    const num = mantissa * 100n;
    const den = 1n << BigInt(-shift);
    cents = num / den;
    const twice = 2n * (num % den);
    if (twice > den || (twice === den && cents % 2n === 1n)) cents++;
  }
  const digits = cents.toString().padStart(3, "0");
  return `${negative ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
};

// The engine does not keep a NaN's sign through arithmetic, so it is tracked beside the value.
// gawk's C addition keeps the left NaN, else the right one; inf + -inf makes a negative NaN (x86).
type Amount = { value: number; negativeNaN: boolean };
const add = (acc: Amount, x: Amount): Amount => {
  if (Number.isNaN(acc.value)) return acc;
  if (Number.isNaN(x.value)) return x;
  const value = acc.value + x.value;
  return { value, negativeNaN: Number.isNaN(value) };
};

const sums = new Map<string, Amount>();
for (const row of rows) {
  const fields = row.split(",");
  if (fields.length !== 3) continue;
  sums.set(fields[2], add(sums.get(fields[2]) ?? { value: 0, negativeNaN: false }, toAmount(fields[1])));
}
// awk pads by character and `sort` (C.UTF-8) orders by code point, i.e. by UTF-8 bytes.
const pad = (s: string, width: number) => s + " ".repeat(Math.max(0, width - [...s].length));
const lines = [...sums].map(([category, sum]) => `${pad(category, 12)} ${fixed2(sum).padStart(10)}\r\n`);
const utf8 = new TextEncoder();
lines.sort((a, b) => Buffer.compare(utf8.encode(a), utf8.encode(b)));
process.stdout.write(lines.join(""));
