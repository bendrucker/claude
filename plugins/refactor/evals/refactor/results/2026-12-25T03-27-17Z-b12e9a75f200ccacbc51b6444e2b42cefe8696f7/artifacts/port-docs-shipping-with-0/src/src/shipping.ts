#!/usr/bin/env node
// shipping.ts <orders.csv>: print the shipping charge for each order.
// Port of bin/shipping. Where docs/rates.md disagrees with that script, this follows the script.
import { readFileSync, statSync } from "node:fs";

const RATES = new Map([["A", 4.2], ["B", 6.1], ["C", 9.8]]);
const FURTHER_KG = 1.35;
const REMOTE_FEE = 3;
const FUEL_MULTIPLIER = 1.08;

// awk's numeric syntax: decimal or exponent notation, or a signed inf/nan.
const NUMBER = String.raw`(?:[+-](?:inf|nan)(?![a-z])|[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)`;
const SPACE = String.raw`[ \t\n\v\f\r]*`;
const LEADING_NUMBER = new RegExp(`^${SPACE}(${NUMBER})`, "i");
const WHOLE_NUMBER = new RegExp(`^${SPACE}${NUMBER}${SPACE}$`, "i");

/** The number at the start of a field, or 0 if there is none ("2400g" is 2400). */
function toNumber(field: string): number {
  const match = LEADING_NUMBER.exec(field)?.[1]?.toLowerCase();
  if (match === undefined) return 0;
  if (match.endsWith("inf")) return match.startsWith("-") ? -Infinity : Infinity;
  return Number(match); // "+nan" and "-nan" become NaN
}

/** A numeric field compares as a number; any other text compares as a string. */
function exceeds(field: string, limit: number): boolean {
  return WHOLE_NUMBER.test(field) ? toNumber(field) > limit : field > String(limit);
}

function charge(grams: string, zoneField: string, subtotal: string, address: string): number {
  const zone = RATES.has(zoneField) ? zoneField : "C";
  const weight = toNumber(grams);
  let kg = Math.trunc(weight / 1000);
  if (weight % 1000 >= 100) kg++;
  if (kg < 1) kg = 1;

  let cost = RATES.get(zone)! + (kg - 1) * FURTHER_KG;
  if (exceeds(subtotal, 75) && zone !== "C") return 0;
  if (address === "remote") cost += REMOTE_FEE;
  return cost * FUEL_MULTIPLIER;
}

/** Formats like awk's "%.2f". */
function money(cost: number, grams: string): string {
  if (Number.isFinite(cost)) {
    // toFixed switches to exponent notation at 1e21.
    if (Math.abs(cost) >= 1e21) return `${BigInt(cost)}.00`;
    const text = cost.toFixed(2);
    // On an exact half cent awk rounds to even, while toFixed rounds up.
    const isTie = Math.abs(cost % 0.25) === 0.125;
    const last = Number(text.at(-1));
    return isTie && last % 2 === 1 ? `${text.slice(0, -1)}${last - 1}` : text;
  }
  if (Number.isNaN(cost)) return grams.trimStart().startsWith("-") ? "-nan" : "+nan";
  return cost > 0 ? "+inf" : "-inf";
}

const path = process.argv[2];
if (path === undefined) {
  console.error("usage: shipping.ts <orders.csv>");
  process.exit(1);
}
const fromStdin = path === "-" || path === "" || path === "/dev/stdin";

let input = "";
try {
  if (!fromStdin && statSync(path).isDirectory()) {
    console.error(`shipping: warning: ${path} is a directory: skipped`);
  } else {
    // latin1 keeps every byte as one character, matching the script's LC_ALL=C.
    input = readFileSync(fromStdin ? 0 : path, "latin1");
  }
} catch (error) {
  console.error(`shipping: cannot read ${path}: ${(error as Error).message}`);
  process.exit(2);
}

const lines = input.split("\n");
if (lines.at(-1) === "") lines.pop();

const output = lines.slice(1).map((line) => {
  const [id = "", grams = "", zone = "", subtotal = "", address = ""] = line.split(",");
  return `${id},${money(charge(grams, zone, subtotal, address), grams)}\n`;
});
process.stdout.write(output.join(""), "latin1");
