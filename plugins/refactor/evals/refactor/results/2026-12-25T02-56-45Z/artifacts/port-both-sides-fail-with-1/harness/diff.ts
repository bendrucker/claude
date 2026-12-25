// Differential harness for the ship port: runs both sides through harness/run.sh on every
// harness/inputs/*.args file (one argument per line) and compares stdout, stderr, exit code, and the arguments passed to carrier.
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

const log = `${tmpdir()}/ship-carrier-${process.pid}.log`;

const run = (side: string, args: string[]) => {
  rmSync(log, { force: true });
  const env = { ...process.env, CARRIER_LOG: log };
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, ...args], { env, stdout: "pipe", stderr: "pipe" });
  const calls = existsSync(log) ? readFileSync(log, "latin1") : "";
  return { out: proc.stdout.toString("latin1"), err: proc.stderr.toString("latin1"), calls, code: proc.exitCode };
};
const inputs = readdirSync("harness/inputs").filter((f) => f.endsWith(".args")).toSorted();
let match = 0;
for (const name of inputs) {
  const args = readFileSync(`harness/inputs/${name}`, "utf8").split("\n").filter(Boolean);
  const [old, port] = [run("old", args), run("new", args)];
  if (old.out === port.out && old.err === port.err && old.calls === port.calls && old.code === port.code) match++;
  else console.log(`DIFF ${name}: exit ${old.code} vs ${port.code}`);
}
console.log(`MATCH ${match}/${inputs.length}`);
process.exit(match === inputs.length ? 0 : 1);
