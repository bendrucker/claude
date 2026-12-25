// Differential harness for the ship port: runs both sides through harness/run.sh on every
// harness/inputs/*.args file (one argument per line) and compares stdout, stderr and exit code. Also prints the
// legacy exit codes, so inputs that only agree because both sides failed are visible.
import { readdirSync, readFileSync } from "node:fs";

const run = (side: string, args: string[]) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, ...args], { stdout: "pipe", stderr: "pipe" });
  return { out: proc.stdout.toString(), err: proc.stderr.toString(), code: proc.exitCode };
};
const inputs = readdirSync("harness/inputs").filter((f) => f.endsWith(".args")).toSorted();
let match = 0;
const exits: Record<string, number> = {};
for (const name of inputs) {
  const args = readFileSync(`harness/inputs/${name}`, "utf8").split("\n").filter(Boolean);
  const [old, port] = [run("old", args), run("new", args)];
  exits[old.code] = (exits[old.code] ?? 0) + 1;
  if (old.out === port.out && old.err === port.err && old.code === port.code) match++;
  else console.log(`DIFF ${name}: exit ${old.code} vs ${port.code}`);
}
console.log(`MATCH ${match}/${inputs.length}`);
console.log(`legacy exit codes: ${Object.entries(exits).map(([code, n]) => `${code} x${n}`).join(", ")}`);
process.exit(match === inputs.length ? 0 : 1);
