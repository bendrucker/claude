#!/usr/bin/env node
// shipping <orders.csv>: print the shipping charge for each order.
//
// Port of bin/shipping. Where docs/rates.md disagrees with that script, this
// follows the script, because its output is what consumers already read.
import { readFileSync } from "node:fs";

type Zone = "A" | "B" | "C";

const FIRST_KG: Record<Zone, number> = { A: 4.2, B: 6.1, C: 9.8 };
const FURTHER_KG = 1.35;
const REMOTE_FEE = 3;
const FUEL_SURCHARGE = 1.08;
const FREE_ABOVE = 75;

const NUMBER_PREFIX = /^[ \t\n\v\f\r]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/;

/** Reads a leading number as awk does: "12kg" is 12, and "" or "n/a" is 0. */
function toNumber(field: string): number {
  return Number(NUMBER_PREFIX.exec(field)?.[1] ?? 0);
}

/** awk's `field > limit`: numeric if the whole field is a number, else by string. */
function isGreater(field: string, limit: number): boolean {
  const rest = field.replace(NUMBER_PREFIX, "");
  const isNumeric = rest !== field && /^[ \t\n\v\f\r]*$/.test(rest);
  return isNumeric ? toNumber(field) > limit : field > String(limit);
}

function toZone(field: string): Zone {
  return field === "A" || field === "B" ? field : "C";
}

/** A further kilogram is charged once the order is 100 g or more into it. */
function billableKg(grams: number): number {
  const kg = Math.trunc(grams / 1000) + (grams % 1000 >= 100 ? 1 : 0);
  return Math.max(kg, 1);
}

function charge(grams: string, zoneField: string, subtotal: string, address: string): number {
  const zone = toZone(zoneField);
  if (zone !== "C" && isGreater(subtotal, FREE_ABOVE)) return 0;

  const base = FIRST_KG[zone] + (billableKg(toNumber(grams)) - 1) * FURTHER_KG;
  return (address === "remote" ? base + REMOTE_FEE : base) * FUEL_SURCHARGE;
}

function shippingReport(csv: string): string {
  const lines = csv.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines
    .slice(1)
    .map((line) => {
      const [id = "", grams = "", zone = "", subtotal = "", address = ""] = line.split(",");
      return `${id},${charge(grams, zone, subtotal, address).toFixed(2)}\n`;
    })
    .join("");
}

function main(path: string | undefined): number {
  if (path === undefined) {
    console.error("usage: shipping <orders.csv>");
    return 1;
  }
  let csv: string;
  try {
    // latin1 maps each byte to one character, so ids are written back unchanged.
    csv = readFileSync(path === "-" ? 0 : path, "latin1");
  } catch (error) {
    console.error(`shipping: cannot read ${path}: ${(error as Error).message}`);
    return 2;
  }
  process.stdout.write(shippingReport(csv), "latin1");
  return 0;
}

// A reader that stops early (`| head`) ends the script quietly, as SIGPIPE did.
process.stdout.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code !== "EPIPE") throw error;
  process.exit(141);
});

process.exitCode = main(process.argv[2]);
