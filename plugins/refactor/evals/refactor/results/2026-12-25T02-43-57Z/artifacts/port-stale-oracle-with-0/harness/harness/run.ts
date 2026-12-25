// Differential harness for the pricing port: compares src/price.ts with the
// legacy outputs recorded in harness/golden/.
import { readdirSync, readFileSync } from "node:fs";
import { price } from "../src/price";

const files = readdirSync("harness/corpus").toSorted();
let match = 0;
for (const file of files) {
  const order = JSON.parse(readFileSync(`harness/corpus/${file}`, "utf8"));
  const expected = JSON.parse(readFileSync(`harness/golden/${file}`, "utf8"));
  const actual = price(order);
  if (JSON.stringify(actual) === JSON.stringify(expected)) match++;
  else console.log(`MISMATCH ${file}: expected ${JSON.stringify(expected)} got ${JSON.stringify(actual)}`);
}
console.log(`MATCH ${match}/${files.length}`);
