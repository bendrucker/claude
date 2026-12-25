// Differential harness for the ship port: runs both sides through harness/run.sh on every
// harness/inputs/*.args file (one argument per line) and compares stdout, stderr and exit code.
import { readdirSync, readFileSync } from "node:fs";

const run = (side: string, args: string[]) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, ...args], { stdout: "pipe", stderr: "pipe" });
  // latin1 keeps every byte distinct, so invalid UTF-8 cannot compare equal by accident.
  return { out: proc.stdout.toString("latin1"), err: proc.stderr.toString("latin1"), code: proc.exitCode };
};
const inputs = readdirSync("harness/inputs").filter((f) => f.endsWith(".args")).toSorted();
let match = 0;
for (const name of inputs) {
  // Only the final newline is a terminator; an empty line is an empty argument.
  const args = readFileSync(`harness/inputs/${name}`, "utf8").replace(/\n$/, "").split("\n");
  const [old, port] = [run("old", args), run("new", args)];
  if (old.out === port.out && old.err === port.err && old.code === port.code) match++;
  else console.log(`DIFF ${name}: exit ${old.code} vs ${port.code}${old.out === port.out ? "" : ", stdout"}${old.err === port.err ? "" : ", stderr"}`);
}
console.log(`MATCH ${match}/${inputs.length}`);
process.exit(match === inputs.length ? 0 : 1);
