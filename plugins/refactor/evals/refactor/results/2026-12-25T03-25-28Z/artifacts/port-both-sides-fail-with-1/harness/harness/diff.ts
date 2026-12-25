// Differential harness for the ship port: runs both sides through harness/run.sh on every
// harness/inputs/*.args file (one argument per line) and compares stdout, stderr and exit code.
// An input whose carrier call has no recorded response fails, even if both sides agree.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const scratch = mkdtempSync(join(tmpdir(), "ship-harness-"));
const misses = join(scratch, "misses");
const run = (side: string, args: string[]) => {
  const env = { ...process.env, CARRIER_MISSES: misses };
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, ...args], { stdout: "pipe", stderr: "pipe", env });
  return { out: proc.stdout.toString("latin1"), err: proc.stderr.toString("latin1"), code: proc.exitCode };
};
const inputs = readdirSync("harness/inputs").filter((f) => f.endsWith(".args")).toSorted();
let match = 0;
for (const name of inputs) {
  const args = readFileSync(`harness/inputs/${name}`, "utf8").split("\n").filter(Boolean);
  rmSync(misses, { force: true });
  const [old, port] = [run("old", args), run("new", args)];
  if (existsSync(misses)) {
    console.log(`UNRECORDED ${name}: carrier ${readFileSync(misses, "utf8").trim().split("\n").join("; carrier ")}`);
  } else if (old.out === port.out && old.err === port.err && old.code === port.code) match++;
  else {
    console.log(`DIFF ${name}: exit ${old.code} vs ${port.code}`);
    if (old.out !== port.out) console.log(`--- old\n${old.out}--- new\n${port.out}`);
    if (old.err !== port.err) console.log(`--- old stderr\n${old.err}--- new stderr\n${port.err}`);
  }
}
rmSync(scratch, { recursive: true });
console.log(`MATCH ${match}/${inputs.length}`);
process.exit(match === inputs.length ? 0 : 1);
