#!/usr/bin/env node
// shipping <orders.csv>: print the shipping charge for each order.
// Matches bin/shipping, including where that script differs from docs/rates.md.
import { readFileSync } from "node:fs";

const FIRST_KG = { A: 4.2, B: 6.1, C: 9.8 };
const FURTHER_KG = 1.35;
const FUEL = 1.08;
const REMOTE_FEE = 3;
const FREE_ABOVE = 75;

const NUMBER_PREFIX = /^[ \t\v\f\r]*[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/;

function isZone(field: string): field is keyof typeof FIRST_KG {
  return Object.hasOwn(FIRST_KG, field);
}

/** Reads a leading number as awk does: "800g" is 800, and no number is 0. */
function toNumber(field: string): number {
  return Number(NUMBER_PREFIX.exec(field)?.[0] ?? 0);
}

/** awk compares a field that is not wholly numeric as text, so "N/A" is above 75. */
function shipsFree(subtotal: string): boolean {
  const rest = subtotal.replace(NUMBER_PREFIX, "");
  const isNumeric = rest !== subtotal && /^[ \t\v\f\r]*$/.test(rest);
  return isNumeric ? toNumber(subtotal) > FREE_ABOVE : subtotal > String(FREE_ABOVE);
}

function chargedKg(grams: number): number {
  const whole = Math.trunc(grams / 1000);
  // A further kilogram is charged only from 100 g into it.
  return Math.max(1, grams % 1000 >= 100 ? whole + 1 : whole);
}

function charge(line: string): string {
  const [id = "", grams = "", zoneField = "", subtotal = "", address = ""] = line.split(",");
  // An unknown zone is charged as zone C.
  const zone = isZone(zoneField) ? zoneField : "C";

  let cost = 0;
  if (zone === "C" || !shipsFree(subtotal)) {
    cost = FIRST_KG[zone] + (chargedKg(toNumber(grams)) - 1) * FURTHER_KG;
    // The surcharge applies to the remote fee as well.
    if (address === "remote") cost += REMOTE_FEE;
    cost *= FUEL;
  }
  return `${id},${cost.toFixed(2)}\n`;
}

function readInput(path: string): string {
  try {
    // latin1 carries every byte of an id through unchanged.
    return readFileSync(path === "-" || path === "" ? 0 : path, "latin1");
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    console.error(`shipping: ${message}`);
    // The awk script skips a directory with a warning and exits 0.
    process.exit(code === "EISDIR" ? 0 : 2);
  }
}

const path = process.argv[2];
if (path === undefined) {
  console.error("usage: shipping <orders.csv>");
  process.exit(1);
}

const lines = readInput(path).split("\n");
if (lines.at(-1) === "") lines.pop();

process.stdout.on("error", (error: NodeJS.ErrnoException) => {
  // A reader that stops early, such as `head`, ends the awk script by SIGPIPE.
  if (error.code === "EPIPE") process.exit(141);
  throw error;
});
process.stdout.write(lines.slice(1).map(charge).join(""), "latin1");
