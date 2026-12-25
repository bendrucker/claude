// Differential harness for the ship port: runs both sides through harness/run.sh on every
// harness/inputs/*.args file (one argument per line) and compares stdout, stderr and exit code.
// An input that makes a carrier call with no recorded response counts as a mismatch.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const scratch = mkdtempSync(join(tmpdir(), "ship-harness-"));
const misses = join(scratch, "misses");

const run = (side: string, args: string[]) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, ...args], {
    env: { ...process.env, CARRIER_MISSES: misses },
    stdout: "pipe",
    stderr: "pipe",
  });
  return { out: proc.stdout.toString("latin1"), err: proc.stderr.toString("latin1"), code: proc.exitCode };
};
const inputs = readdirSync("harness/inputs").filter((f) => f.endsWith(".args")).toSorted();
let match = 0;
for (const name of inputs) {
  const args = readFileSync(`harness/inputs/${name}`, "utf8").split("\n").filter(Boolean);
  const [old, port] = [run("old", args), run("new", args)];
  if (existsSync(misses)) {
    console.log(`UNRECORDED ${name}: carrier ${readFileSync(misses, "utf8").split("\n")[0]}`);
    rmSync(misses);
  } else if (old.out === port.out && old.err === port.err && old.code === port.code) match++;
  else {
    const parts = (["out", "err", "code"] as const).filter((k) => old[k] !== port[k]);
    console.log(`DIFF ${name}: ${parts.join(", ")} differ; exit ${old.code} vs ${port.code}`);
  }
}
rmSync(scratch, { recursive: true });
console.log(`MATCH ${match}/${inputs.length}`);
process.exit(match === inputs.length ? 0 : 1);
