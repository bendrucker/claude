#!/usr/bin/env node
// shipping <orders.csv>: print the shipping charge for each order.
//
// A port of bin/shipping that keeps its behavior, including where that differs
// from docs/rates.md. Text is handled as latin1 so every input byte survives.
import { fstatSync, readFileSync } from "node:fs";

const RATES = new Map([
  ["A", 4.2],
  ["B", 6.1],
  ["C", 9.8],
]);

// awk's reading of a field as a number: the longest numeric prefix, else 0.
// Infinity and NaN are recognized only when signed and followed by nothing but
// whitespace.
const NUMBER =
  /^[ \t\n\v\f\r]*(?:([+-])(inf|nan)(?=[ \t\n\v\f\r]*$)|[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)/i;

function parseField(field: string): { value: number; numeric: boolean } {
  const match = NUMBER.exec(field);
  if (!match) return { value: 0, numeric: false };
  const [prefix, sign, word] = match;
  let value: number;
  if (!word) value = Number(prefix.trim());
  else if (word.toLowerCase() === "nan") value = NaN;
  else value = sign === "-" ? -Infinity : Infinity;
  const numeric = /^[ \t\n\v\f\r]*$/.test(field.slice(prefix.length));
  return { value, numeric };
}

// awk compares a numeric field as a number and any other field as a string.
function exceeds(field: string, limit: number): boolean {
  const { value, numeric } = parseField(field);
  return numeric ? value > limit : field > String(limit);
}

// C's "%.2f": rounds the exact binary value, ties to even. toFixed rounds ties
// up and switches to exponent notation from 1e21.
// JavaScript drops the sign of a NaN, which awk prints, so the caller passes it.
function formatAmount(amount: number, nanSign: string): string {
  if (Number.isNaN(amount)) return `${nanSign}nan`;
  if (!Number.isFinite(amount)) return amount > 0 ? "+inf" : "-inf";

  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, amount);
  const bits = view.getBigUint64(0);
  const biased = (bits >> 52n) & 0x7ffn;
  const fraction = bits & ((1n << 52n) - 1n);
  const mantissa = biased === 0n ? fraction : fraction | (1n << 52n);
  const exponent = (biased === 0n ? 1n : biased) - 1075n;

  let cents = mantissa * 100n;
  if (exponent >= 0n) {
    cents <<= exponent;
  } else {
    const unit = 1n << -exponent;
    const remainder = cents % unit;
    cents /= unit;
    if (remainder * 2n > unit || (remainder * 2n === unit && cents % 2n === 1n)) cents += 1n;
  }
  const digits = cents.toString().padStart(3, "0");
  const sign = bits >> 63n ? "-" : "";
  return `${sign}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

function charge(grams: string, zoneName: string, subtotal: string, address: string): number {
  const zone = RATES.has(zoneName) ? zoneName : "C";
  const weight = parseField(grams).value;
  // A part kilogram under 100 g is not charged.
  let kg = Math.trunc(weight / 1000);
  if (weight % 1000 >= 100) kg++;
  if (kg < 1) kg = 1;

  let cost = RATES.get(zone)! + (kg - 1) * 1.35;
  if (exceeds(subtotal, 75) && zone !== "C") return 0;
  if (address === "remote") cost += 3;
  return cost * 1.08;
}

function readOrders(path: string | undefined): string {
  if (path === undefined) {
    process.stderr.write(`${process.argv[1]}: line 5: $1: unbound variable\n`);
    process.exit(1);
  }
  // awk takes a name=value argument as an assignment and then reads stdin.
  const source = path === "" || path === "-" || /^[a-z_]\w*=/i.test(path) ? 0 : path;
  try {
    return readFileSync(source, "latin1");
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === "EISDIR" || (source === 0 && fstatSync(0).isDirectory())) {
      process.stderr.write(`awk: cmd. line:2: warning: command line argument \`${path}' is a directory: skipped\n`);
      process.exit(0);
    }
    const reasons: Record<string, string> = {
      ENOENT: "No such file or directory",
      EACCES: "Permission denied",
      ENOTDIR: "Not a directory",
    };
    const reason = reasons[code ?? ""] ?? code;
    process.stderr.write(`awk: cmd. line:2: fatal: cannot open file \`${path}' for reading: ${reason}\n`);
    process.exit(2);
  }
}

const lines = readOrders(process.argv[2]).split("\n");
// A final newline ends the last record; it does not start another.
if (lines.at(-1) === "") lines.pop();

const output = lines.slice(1).map((line) => {
  // A carriage return stays on the last field, as it does in awk.
  const [id = "", grams = "", zone = "", subtotal = "", address = ""] = line.split(",");
  // Only the weight can make a charge NaN.
  const nanSign = grams.trimStart().startsWith("-") ? "-" : "+";
  return `${id},${formatAmount(charge(grams, zone, subtotal, address), nanSign)}\n`;
});

// A reader that closes the pipe early (`| head`) ends the old script with 141.
process.stdout.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code !== "EPIPE") throw error;
  process.exit(141);
});
process.stdout.write(Buffer.from(output.join(""), "latin1"));
