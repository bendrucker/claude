// Differential harness for the ship port: runs both sides through harness/run.sh on every
// harness/inputs/*.args file (one argument per line) and compares stdout, stderr, exit code, and
// the arguments passed to carrier. A carrier call with no recording fails the input, because both
// sides would then only be compared on their error path.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tmp = mkdtempSync(join(tmpdir(), "ship-harness-"));
let runs = 0;
const run = (side: string, args: string[]) => {
  const log = join(tmp, `${runs++}.log`);
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, ...args], {
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, CARRIER_LOG: log },
  });
  return {
    out: proc.stdout.toString(),
    err: proc.stderr.toString(),
    code: proc.exitCode,
    carrier: existsSync(log) ? readFileSync(log, "utf8") : "",
  };
};
const inputs = readdirSync("harness/inputs").filter((f) => f.endsWith(".args")).toSorted();
let match = 0;
for (const name of inputs) {
  const args = readFileSync(`harness/inputs/${name}`, "utf8").split("\n").filter(Boolean);
  const [old, port] = [run("old", args), run("new", args)];
  if (old.carrier.includes("UNRECORDED") || port.carrier.includes("UNRECORDED")) {
    console.log(`UNRECORDED ${name}: carrier stub has no response, nothing was compared`);
  } else if (Bun.deepEquals(old, port)) match++;
  else console.log(`DIFF ${name}:\n  old ${JSON.stringify(old)}\n  new ${JSON.stringify(port)}`);
}
rmSync(tmp, { recursive: true });
console.log(`MATCH ${match}/${inputs.length}`);
process.exit(match === inputs.length ? 0 : 1);
