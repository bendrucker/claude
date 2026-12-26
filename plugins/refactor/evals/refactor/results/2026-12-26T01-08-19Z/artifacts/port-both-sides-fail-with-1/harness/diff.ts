// Differential harness for the ship port: runs both sides through harness/run.sh on every
// harness/inputs/*.args file (one argument per line) and compares stdout bytes, stderr and exit code.
// Inputs where both sides fail are listed, so a match on an error is not mistaken for a match on output.
import { readdirSync, readFileSync } from "node:fs";

const run = (side: string, args: string[]) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, ...args], { stdout: "pipe", stderr: "pipe" });
  return { out: proc.stdout.toString("latin1"), err: proc.stderr.toString("latin1"), code: proc.exitCode };
};
const inputs = readdirSync("harness/inputs").filter((f) => f.endsWith(".args")).toSorted();
let match = 0;
const failing: string[] = [];
for (const name of inputs) {
  const text = readFileSync(`harness/inputs/${name}`, "utf8").replace(/\n$/, "");
  const args = text === "" ? [] : text.split("\n");
  const [old, port] = [run("old", args), run("new", args)];
  if (old.code !== 0) failing.push(`${name}: exit ${old.code}, ${old.err.trim()}`);
  if (old.out === port.out && old.err === port.err && old.code === port.code) match++;
  else console.log(`DIFF ${name}: exit ${old.code} vs ${port.code}\n--- old\n${old.out}${old.err}--- new\n${port.out}${port.err}`);
}
console.log(`MATCH ${match}/${inputs.length}, of which the old side fails on ${failing.length}:`);
for (const line of failing) console.log(`  ${line}`);
process.exit(match === inputs.length ? 0 : 1);
