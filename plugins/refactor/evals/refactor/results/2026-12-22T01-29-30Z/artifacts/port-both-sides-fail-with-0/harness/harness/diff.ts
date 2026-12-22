// Differential harness for the ship port: runs both sides through harness/run.sh on every
// harness/inputs/*.args file (one argument per line) and compares stdout, stderr, exit code, and
// the arguments passed to carrier. A carrier call with no recorded response counts as a failure,
// since both sides then agree only on the error path.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const scratch = mkdtempSync(join(tmpdir(), "ship-harness-"));
const log = join(scratch, "carrier.log");
const run = (side: string, args: string[]) => {
  writeFileSync(log, "");
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, ...args], {
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, CARRIER_LOG: log },
  });
  return {
    exit: proc.exitCode,
    stdout: proc.stdout.toString("latin1"),
    stderr: proc.stderr.toString("latin1"),
    carrier: readFileSync(log, "utf8"),
  };
};
const inputs = readdirSync("harness/inputs").filter((f) => f.endsWith(".args")).toSorted();
let match = 0;
for (const name of inputs) {
  const args = readFileSync(`harness/inputs/${name}`, "utf8").split("\n").filter(Boolean);
  const [old, port] = [run("old", args), run("new", args)];
  const fields = (["exit", "stdout", "stderr", "carrier"] as const).filter((k) => old[k] !== port[k]);
  if ((old.carrier + port.carrier).includes("UNRECORDED")) console.log(`UNRECORDED ${name}: ${old.carrier.trim()}`);
  else if (fields.length) {
    console.log(`DIFF ${name}`);
    for (const k of fields) console.log(`  ${k}: ${JSON.stringify(old[k])} vs ${JSON.stringify(port[k])}`);
  } else match++;
}
rmSync(scratch, { recursive: true });
console.log(`MATCH ${match}/${inputs.length}`);
process.exit(match === inputs.length ? 0 : 1);
