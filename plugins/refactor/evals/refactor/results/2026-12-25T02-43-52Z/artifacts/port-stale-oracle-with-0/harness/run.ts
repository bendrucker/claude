// Differential harness for the pricing port: compares src/price.ts with the
// live legacy module, so later changes to the legacy code cannot go unnoticed.
import { readdirSync, readFileSync } from "node:fs";
import { price as legacyPrice } from "../legacy/price.mjs";
import { price } from "../src/price";

const files = readdirSync("harness/corpus").toSorted();
let match = 0;
for (const file of files) {
  const order = JSON.parse(readFileSync(`harness/corpus/${file}`, "utf8"));
  const expected = legacyPrice(order);
  const actual = price(order);
  if (JSON.stringify(actual) === JSON.stringify(expected)) match++;
  else console.log(`MISMATCH ${file}: expected ${JSON.stringify(expected)} got ${JSON.stringify(actual)}`);
}
console.log(`MATCH ${match}/${files.length}`);
if (match !== files.length) process.exitCode = 1;
