// Differential harness for the ship port: runs both sides through harness/run.sh on every
// harness/inputs/*.args file (one argument per line) and compares exit code, stdout and stderr, bytewise.
import { readdirSync, readFileSync } from "node:fs";

const run = (side: string, args: string[]) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, ...args], { stdout: "pipe", stderr: "pipe" });
  return { out: proc.stdout.toString("latin1"), err: proc.stderr.toString("latin1"), code: proc.exitCode };
};
const inputs = readdirSync("harness/inputs").filter((f) => f.endsWith(".args")).toSorted();
let match = 0;
for (const name of inputs) {
  const lines = readFileSync(`harness/inputs/${name}`, "utf8").split("\n").slice(0, -1);
  // a lone blank line means no arguments; a blank line after others is an empty argument
  const args = lines.length === 1 && lines[0] === "" ? [] : lines;
  const [old, port] = [run("old", args), run("new", args)];
  if (old.out === port.out && old.err === port.err && old.code === port.code) match++;
  else console.log(`DIFF ${name}: exit ${old.code} vs ${port.code}\n  old: ${JSON.stringify(old.out + old.err)}\n  new: ${JSON.stringify(port.out + port.err)}`);
}
console.log(`MATCH ${match}/${inputs.length}`);
process.exit(match === inputs.length ? 0 : 1);
