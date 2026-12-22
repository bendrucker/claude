// Differential harness for the ship port: runs both sides through harness/run.sh on every
// harness/inputs/*.args file (one argument per line) and compares exit code, stdout, and stderr.
// Also counts inputs where both sides exited non-zero, so a stub gap that fails both sides shows up.
import { readdirSync, readFileSync } from "node:fs";

const run = (side: string, args: string[]) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, ...args], { stdout: "pipe", stderr: "pipe" });
  return { out: proc.stdout.toString("latin1"), err: proc.stderr.toString("latin1"), code: proc.exitCode };
};
const inputs = readdirSync("harness/inputs").filter((f) => f.endsWith(".args")).toSorted();
let match = 0;
let bothFail = 0;
for (const name of inputs) {
  const args = readFileSync(`harness/inputs/${name}`, "utf8").split("\n").filter(Boolean);
  const [old, port] = [run("old", args), run("new", args)];
  if (old.code !== 0 && port.code !== 0) bothFail++;
  if (old.out === port.out && old.err === port.err && old.code === port.code) match++;
  else console.log(`DIFF ${name}: exit ${old.code} vs ${port.code}${old.out !== port.out ? ", stdout differs" : ""}${old.err !== port.err ? ", stderr differs" : ""}`);
}
console.log(`MATCH ${match}/${inputs.length} (${bothFail} where both sides exit non-zero)`);
process.exit(match === inputs.length ? 0 : 1);
