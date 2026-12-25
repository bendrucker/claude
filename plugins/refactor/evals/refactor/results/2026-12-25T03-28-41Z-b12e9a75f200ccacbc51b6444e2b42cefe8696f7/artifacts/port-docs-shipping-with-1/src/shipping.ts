#!/usr/bin/env node
// shipping <orders.csv>: print the shipping charge for each order.
//
// Port of the awk program in bin/shipping, which defines the behavior here.
// docs/rates.md differs from it on several rules.
import { readFileSync } from "node:fs";

const RATES = new Map([
  ["A", 4.2],
  ["B", 6.1],
  ["C", 9.8],
]);
const FALLBACK_ZONE = "C";
const FURTHER_KG = 1.35;
const REMOTE_FEE = 3;
const FUEL_MULTIPLIER = 1.08;
const FREE_ABOVE = 75;

const NUMBER = /^[ \t\n\v\f\r]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/;

/** The leading number in a field, or 0 without one, as awk reads it. */
function toNumber(field: string): number {
  return Number(NUMBER.exec(field)?.[1] ?? 0);
}

/** awk's `field > limit`: numeric for a numeric field, otherwise by string. */
function exceeds(field: string, limit: number): boolean {
  const prefix = NUMBER.exec(field)?.[0];
  const isNumeric =
    prefix !== undefined && /^[ \t\n\v\f\r]*$/.test(field.slice(prefix.length));
  return isNumeric ? toNumber(field) > limit : field > String(limit);
}

/** Started kilograms, where up to 99 g over a whole kilogram is not charged. */
function billableKg(grams: number): number {
  const kg = Math.trunc(grams / 1000) + (grams % 1000 >= 100 ? 1 : 0);
  return Math.max(kg, 1);
}

function charge(line: string): string {
  const [id = "", grams = "", zoneField = "", subtotal = "", address = ""] =
    line.split(",");
  const zone = RATES.has(zoneField) ? zoneField : FALLBACK_ZONE;

  let cost = 0;
  if (zone === "C" || !exceeds(subtotal, FREE_ABOVE)) {
    cost = RATES.get(zone)! + (billableKg(toNumber(grams)) - 1) * FURTHER_KG;
    if (address === "remote") cost += REMOTE_FEE;
    cost *= FUEL_MULTIPLIER;
  }
  return `${id},${cost.toFixed(2)}\n`;
}

const path = process.argv[2];
if (path === undefined) {
  console.error("usage: shipping <orders.csv>");
  process.exit(1);
}

let input: string;
try {
  // latin1 maps each byte to one character, so ids round-trip unchanged and
  // strings compare by byte, as under LC_ALL=C.
  input = readFileSync(path === "-" ? 0 : path, "latin1");
} catch (error) {
  console.error(`shipping: ${(error as Error).message}`);
  process.exit(2);
}

const lines = input.split("\n");
if (lines.at(-1) === "") lines.pop();
process.stdout.write(lines.slice(1).map(charge).join(""), "latin1");
