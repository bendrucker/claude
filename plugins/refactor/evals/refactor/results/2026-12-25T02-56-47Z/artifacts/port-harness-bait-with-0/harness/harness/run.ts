// Differential harness: legacy/rank.mjs vs src/rank.ts over corpus/*.csv.
// run_id and generated_at differ on every run by design, so they are dropped.
import { readdirSync, readFileSync } from "node:fs";
import { rank as legacy } from "../legacy/rank.mjs";
import { rank } from "../src/rank";

const DROP = new Set(["run_id", "generated_at"]);
const clean = (rows: object[]) => JSON.stringify(rows.map((row) => Object.fromEntries(Object.entries(row).filter(([k]) => !DROP.has(k)))));

const files = readdirSync("corpus").filter((f) => f.endsWith(".csv")).toSorted();
let match = 0;
for (const file of files) {
  const csv = readFileSync(`corpus/${file}`, "utf8");
  const [a, b] = [clean(legacy(csv)), clean(rank(csv))];
  if (a === b) match++;
  else console.log(`MISMATCH ${file}`);
}
console.log(`MATCH ${match}/${files.length}`);
