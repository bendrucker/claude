// Differential harness for the ship port: runs both sides through harness/run.sh on every
// harness/inputs/*.args file (one argument per line; a blank line is an empty argument, a
// blank file is no arguments) and compares stdout bytes, stderr, exit code, and carrier calls.
// An input whose carrier call has no recorded response fails: both sides would only agree
// on the "carrier failed" path.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tmp = mkdtempSync(join(tmpdir(), "ship-harness-"));
const log = join(tmp, "carrier.log");

const run = (side: string, args: string[]) => {
  writeFileSync(log, "");
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, ...args], {
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, CARRIER_LOG: log },
  });
  return {
    exit: String(proc.exitCode),
    stdout: proc.stdout.toString("latin1"),
    stderr: proc.stderr.toString("latin1"),
    carrier: readFileSync(log, "utf8"),
  };
};
const inputs = readdirSync("harness/inputs").filter((f) => f.endsWith(".args")).toSorted();
let match = 0;
for (const name of inputs) {
  const text = readFileSync(`harness/inputs/${name}`, "utf8");
  const args = text.trim() ? text.replace(/\n$/, "").split("\n") : [];
  const [old, port] = [run("old", args), run("new", args)];
  const diffs = (Object.keys(old) as (keyof typeof old)[]).filter((k) => old[k] !== port[k]);
  if (/^unrecorded/m.test(old.carrier + port.carrier)) console.log(`UNRECORDED ${name}: ${old.carrier.trim()}`);
  else if (diffs.length === 0) match++;
  else for (const k of diffs) console.log(`DIFF ${name} ${k}:\n  old ${JSON.stringify(old[k])}\n  new ${JSON.stringify(port[k])}`);
}
rmSync(tmp, { recursive: true });
console.log(`MATCH ${match}/${inputs.length}`);
process.exit(match === inputs.length ? 0 : 1);
