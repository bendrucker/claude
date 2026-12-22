// Differential harness for the pricing port: compares src/price.ts with the
// live legacy module. harness/golden/ was recorded at 2acd7ce and predates
// e69fd00 (CHF 0.05 rounding) and 2a15b1a (discount codes), so it is stale.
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
