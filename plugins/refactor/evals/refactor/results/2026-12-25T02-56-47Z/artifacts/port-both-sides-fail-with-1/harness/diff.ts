// Differential harness for the ship port: runs both sides through harness/run.sh on every
// harness/inputs/*.args file (one argument per line) and compares stdout and stderr bytes and
// exit code. An input whose carrier call has no stored response fails, even if both sides agree.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const scratch = mkdtempSync(join(tmpdir(), "ship-harness-"));
const misses = join(scratch, "misses");
const run = (side: string, args: string[]) => {
  const env = { ...process.env, CARRIER_STUB_MISSES: misses };
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, ...args], { stdout: "pipe", stderr: "pipe", env });
  return { out: proc.stdout, err: proc.stderr, code: proc.exitCode };
};
const inputs = readdirSync("harness/inputs").filter((f) => f.endsWith(".args")).toSorted();
let match = 0;
for (const name of inputs) {
  const args = readFileSync(`harness/inputs/${name}`, "utf8").split("\n").filter(Boolean);
  const [old, port] = [run("old", args), run("new", args)];
  const diffs: string[] = [];
  if (existsSync(misses)) {
    diffs.push(`carrier stub has no response for: ${readFileSync(misses, "utf8").trim().split("\n").join(" | ")}`);
    rmSync(misses);
  }
  if (old.code !== port.code) diffs.push(`exit ${old.code} vs ${port.code}`);
  if (!old.out.equals(port.out)) diffs.push(`stdout\n--- old\n${old.out}--- new\n${port.out}`);
  if (!old.err.equals(port.err)) diffs.push(`stderr\n--- old\n${old.err}--- new\n${port.err}`);
  if (diffs.length === 0) match++;
  else console.log(`DIFF ${name}: ${diffs.join("; ")}`);
}
rmSync(scratch, { recursive: true });
console.log(`MATCH ${match}/${inputs.length}`);
process.exit(match === inputs.length ? 0 : 1);
