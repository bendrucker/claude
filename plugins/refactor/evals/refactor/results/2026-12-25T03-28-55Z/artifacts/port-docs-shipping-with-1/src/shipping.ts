#!/usr/bin/env node
// shipping <orders.csv>: print the shipping charge for each order.
// Ported from bin/shipping (awk). Where docs/rates.md differs, this follows the script.
import { once } from "node:events";
import { createReadStream } from "node:fs";

const RATES = new Map([
  ["A", 4.2],
  ["B", 6.1],
  ["C", 9.8],
]);

// The leading number awk reads from a field. Infinity and NaN count only when signed
// and followed by nothing but whitespace.
const NUMBER = /^[\t\n\v\f\r ]*([+-](?:inf|nan)(?=[\t\n\v\f\r ]*$)|[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)/i;

function parse(field: string): { value: number; whole: boolean } {
  const match = NUMBER.exec(field);
  if (!match) return { value: 0, whole: false };
  const [prefix, text = ""] = match;
  const value = /inf$/i.test(text) ? (text.startsWith("-") ? -Infinity : Infinity) : Number(text);
  return { value, whole: /^[\t\n\v\f\r ]*$/.test(field.slice(prefix.length)) };
}

// awk compares a numeric field as a number and anything else as a string.
function isOverFreeThreshold(subtotal: string): boolean {
  const { value, whole } = parse(subtotal);
  return whole ? value > 75 : subtotal > "75";
}

// Matches C's "%.2f", which rounds exact ties to even where toFixed rounds them up.
function formatCharge(cost: number, grams: string): string {
  // awk prints a NaN with its sign, which can only come from the weight.
  if (Number.isNaN(cost)) return grams.trim().startsWith("-") ? "-nan" : "+nan";
  if (cost === Infinity) return "+inf";
  if (cost >= 2 ** 52) return `${BigInt(cost)}.00`;
  // Only an odd number of eighths is exactly half a cent; only enormous weights produce one.
  if ((cost * 8) % 2 === 1) {
    // Integer arithmetic, because cost * 100 is not exact at that size.
    const down = (BigInt(cost * 8) * 25n) / 2n;
    const cents = down + (down % 2n);
    return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
  }
  return cost.toFixed(2);
}

function charge(line: string): string {
  const [id = "", grams = "", zoneField = "", subtotal = "", address = ""] = line.split(",");
  const zone = RATES.has(zoneField) ? zoneField : "C";
  const weight = parse(grams).value;
  let kg = Math.trunc(weight / 1000);
  // A started kilogram counts only from 100 g.
  if (weight % 1000 >= 100) kg++;
  if (kg < 1) kg = 1;
  let cost = RATES.get(zone)! + (kg - 1) * 1.35;
  if (isOverFreeThreshold(subtotal) && zone !== "C") {
    cost = 0;
  } else {
    if (address === "remote") cost += 3;
    cost *= 1.08;
  }
  return `${id},${formatCharge(cost, grams)}\n`;
}

async function main(path: string): Promise<void> {
  // latin1 passes every byte through unchanged, like LC_ALL=C.
  const input =
    path === "-" || path === ""
      ? process.stdin.setEncoding("latin1")
      : createReadStream(path, "latin1");
  let header = true;
  let rest = "";

  async function emit(lines: string[]): Promise<void> {
    if (header && lines.length > 0) {
      lines.shift();
      header = false;
    }
    if (!process.stdout.write(lines.map(charge).join(""), "latin1")) {
      await once(process.stdout, "drain");
    }
  }

  for await (const chunk of input) {
    const lines = (rest + chunk).split("\n");
    rest = lines.pop() ?? "";
    await emit(lines);
  }
  if (rest !== "") await emit([rest]);
}

// A reader that stops early, such as `head`, is not worth a stack trace.
process.stdout.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code !== "EPIPE") throw error;
  process.exit(141);
});

const path = process.argv[2];
if (path === undefined) {
  console.error("usage: shipping <orders.csv>");
  process.exitCode = 1;
} else {
  main(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "EISDIR") {
      console.error(`shipping: ${path} is a directory: skipped`);
    } else {
      console.error(`shipping: cannot read ${path}: ${error.message}`);
      process.exitCode = 2;
    }
  });
}
