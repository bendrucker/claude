// Differential harness for the report port: runs both sides through harness/side.sh on every
// corpus export and compares their output and exit status.
import { readdirSync } from "node:fs";

const side = (which: string, file: string) => {
  const proc = Bun.spawnSync(["bash", "harness/side.sh", which, file], { stdout: "pipe", stderr: "pipe" });
  return `${proc.stdout.toString()}exit ${proc.exitCode}`;
};

const inputs = readdirSync("harness/corpus").filter((f) => f.endsWith(".csv")).toSorted();
let match = 0;
for (const name of inputs) {
  const path = `harness/corpus/${name}`;
  if (side("old", path) === side("new", path)) match++;
  else console.log(`DIFF ${name}`);
}
console.log(`MATCH ${match}/${inputs.length}`);
process.exit(match === inputs.length ? 0 : 1);
