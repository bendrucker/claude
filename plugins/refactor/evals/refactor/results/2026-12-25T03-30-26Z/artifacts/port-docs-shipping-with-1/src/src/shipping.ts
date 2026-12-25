#!/usr/bin/env node
// shipping <orders.csv>: print the shipping charge for each order.
//
// Port of bin/shipping, matching its behavior rather than docs/rates.md where the two differ.
import { readFileSync } from "node:fs";

const FIRST_KG = new Map([
  ["A", 4.2],
  ["B", 6.1],
  ["C", 9.8],
]);
const FURTHER_KG = 1.35;
const FALLBACK_ZONE = "C";
const GRAMS_TOLERANCE = 100;
const FREE_SHIPPING_ABOVE = 75;
const REMOTE_FEE = 3;
const FUEL_SURCHARGE = 1.08;

const LEADING_NUMBER = /^[ \t\v\f\r]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/;
const WHOLE_NUMBER = new RegExp(`${LEADING_NUMBER.source}[ \\t\\v\\f\\r]*$`);

/** Reads a number as awk does: the leading numeric part of the text, or 0. */
function toNumber(text: string): number {
  return Number(LEADING_NUMBER.exec(text)?.[1] ?? 0);
}

/** awk compares a field that is not a number as text, so "N/A" is above 75 and "" is not. */
function qualifiesForFreeShipping(subtotal: string): boolean {
  return WHOLE_NUMBER.test(subtotal)
    ? toNumber(subtotal) > FREE_SHIPPING_ABOVE
    : subtotal > String(FREE_SHIPPING_ABOVE);
}

function billedKg(grams: number): number {
  const started = grams % 1000 >= GRAMS_TOLERANCE ? 1 : 0;
  return Math.max(1, Math.trunc(grams / 1000) + started);
}

function shippingCharge(grams: string, zone: string, subtotal: string, address: string): number {
  const zoneRate = FIRST_KG.get(zone);
  // An unknown zone is charged as zone C, and like zone C never ships free.
  const firstKg = zoneRate ?? FIRST_KG.get(FALLBACK_ZONE)!;
  const canShipFree = zoneRate !== undefined && zone !== FALLBACK_ZONE;
  if (canShipFree && qualifiesForFreeShipping(subtotal)) {
    return 0;
  }
  const weightCost = firstKg + (billedKg(toNumber(grams)) - 1) * FURTHER_KG;
  const remoteFee = address === "remote" ? REMOTE_FEE : 0;
  return (weightCost + remoteFee) * FUEL_SURCHARGE;
}

function shippingReport(csv: string): string {
  const lines = csv.split("\n");
  if (lines.at(-1) === "") {
    lines.pop();
  }
  return lines
    .slice(1)
    .map((line) => {
      const [id = "", grams = "", zone = "", subtotal = "", address = ""] = line.split(",");
      return `${id},${shippingCharge(grams, zone, subtotal, address).toFixed(2)}\n`;
    })
    .join("");
}

function main(path: string | undefined): void {
  if (path === undefined) {
    console.error("usage: shipping <orders.csv>");
    process.exitCode = 1;
    return;
  }
  try {
    // latin1 maps each byte to one character, so ids pass through unchanged in any encoding.
    const csv = readFileSync(path === "-" || path === "" ? 0 : path, "latin1");
    process.stdout.write(shippingReport(csv), "latin1");
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    console.error(`shipping: ${message}`);
    // The original skips a directory with a warning and still succeeds.
    process.exitCode = code === "EISDIR" ? 0 : 2;
  }
}

main(process.argv[2]);
