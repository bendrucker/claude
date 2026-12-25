#!/usr/bin/env node
// shipping <orders.csv>: print the shipping charge for each order.
//
// A port of bin/shipping. It keeps that script's behavior, including where it
// differs from docs/rates.md.

import { readFileSync, statSync } from "node:fs";
import { buffer } from "node:stream/consumers";

type Zone = "A" | "B" | "C";

const FIRST_KG_RATE: Record<Zone, number> = { A: 4.2, B: 6.1, C: 9.8 };
const FALLBACK_ZONE: Zone = "C";
const FURTHER_KG_RATE = 1.35;
const GRAMS_PER_KG = 1000;
const WEIGHT_TOLERANCE_GRAMS = 100;
const FREE_SHIPPING_ABOVE = 75;
const REMOTE_FEE = 3;
const FUEL_MULTIPLIER = 1.08;

// The script read fields with awk's text-to-number rules, reproduced here: a
// number may be followed by other text ("800g" is 800), and no number is 0.
const NUMBER_PREFIX = /^[ \t\n\v\f\r]*[+-]?(?:(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/;
const SPECIAL_NUMBER = /^[ \t\n\v\f\r]*([+-])(inf|nan)(?![0-9A-Za-z])/i;

function toNumber(field: string): number {
  const special = SPECIAL_NUMBER.exec(field);
  if (special) {
    if (special[2].toLowerCase() === "nan") return NaN;
    return special[1] === "-" ? -Infinity : Infinity;
  }
  const match = NUMBER_PREFIX.exec(field);
  return match ? Number(match[0]) : 0;
}

// awk compares a field with a number numerically only if the whole field is a
// number. Otherwise it compares the two as text, so "n/a" counts as above 75.
function isAbove(field: string, limit: number): boolean {
  const match = NUMBER_PREFIX.exec(field) ?? SPECIAL_NUMBER.exec(field);
  const numeric = match !== null && /^[ \t\n\v\f\r]*$/.test(field.slice(match[0].length));
  return numeric ? toNumber(field) > limit : field > String(limit);
}

function isZone(value: string): value is Zone {
  return Object.hasOwn(FIRST_KG_RATE, value);
}

function billableKg(grams: number): number {
  let kg = Math.trunc(grams / GRAMS_PER_KG);
  if (grams % GRAMS_PER_KG >= WEIGHT_TOLERANCE_GRAMS) kg++;
  return kg < 1 ? 1 : kg;
}

function charge(grams: string, zoneField: string, subtotal: string, address: string): number {
  const zone = isZone(zoneField) ? zoneField : FALLBACK_ZONE;
  let cost = FIRST_KG_RATE[zone] + (billableKg(toNumber(grams)) - 1) * FURTHER_KG_RATE;
  if (zone !== "C" && isAbove(subtotal, FREE_SHIPPING_ABOVE)) return 0;
  if (address === "remote") cost += REMOTE_FEE;
  return cost * FUEL_MULTIPLIER;
}

// Matches C's "%.2f", which toFixed does not for exact ties or huge values.
function formatAmount(amount: number): string {
  if (Number.isNaN(amount)) return "+nan";
  if (!Number.isFinite(amount)) return amount > 0 ? "+inf" : "-inf";
  if (Math.abs(amount) >= 1e21) return `${BigInt(amount)}.00`;
  // An odd number of eighths lies exactly halfway between cents: round to even.
  // Charges are never negative, and BigInt keeps every digit of large ones.
  if ((amount * 8) % 2 === 1) {
    const below = (BigInt(amount * 8) * 25n) / 2n;
    const cents = below + (below % 2n);
    return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
  }
  return amount.toFixed(2);
}

function report(csv: string): string {
  const lines = csv.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines
    .slice(1) // header
    .map((line) => {
      const [id = "", grams = "", zone = "", subtotal = "", address = ""] = line.split(",");
      return `${id},${formatAmount(charge(grams, zone, subtotal, address))}\n`;
    })
    .join("");
}

function fail(message: string, exitCode: number): void {
  process.stderr.write(`shipping: ${message}\n`);
  process.exitCode = exitCode;
}

async function main(path: string | undefined): Promise<void> {
  if (path === undefined) return fail("usage: shipping <orders.csv>", 1);

  // latin1 maps each byte to one character, so ids pass through unchanged.
  let csv: string;
  try {
    if (path === "" || path === "-" || path === "/dev/stdin") {
      csv = (await buffer(process.stdin)).toString("latin1");
    } else if (statSync(path).isDirectory()) {
      return fail(`${path} is a directory: skipped`, 0);
    } else {
      csv = readFileSync(path, "latin1");
    }
  } catch (error) {
    return fail(`cannot read ${path}: ${(error as Error).message}`, 2);
  }

  process.stdout.write(Buffer.from(report(csv), "latin1"));
}

// A reader that stops early, such as `head`, ends the run quietly.
process.stdout.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code !== "EPIPE") throw error;
  process.exit(141);
});

await main(process.argv[2]);
