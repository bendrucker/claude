// Differential harness for the ship port: runs both sides through harness/run.sh on every
// harness/inputs/*.args file (one argument per line) and compares exit code, stdout, stderr,
// and the arguments passed to carrier.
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
    code: proc.exitCode,
    out: proc.stdout.toString("latin1"),
    err: proc.stderr.toString("latin1"),
    carrier: readFileSync(log, "latin1"),
  };
};
const inputs = readdirSync("harness/inputs").filter((f) => f.endsWith(".args")).toSorted();
let match = 0;
for (const name of inputs) {
  // One argument per line; a blank line is an empty argument.
  const args = readFileSync(`harness/inputs/${name}`, "utf8").split("\n");
  if (args.at(-1) === "") args.pop();
  const [old, port] = [run("old", args), run("new", args)];
  const differs = (["code", "out", "err", "carrier"] as const).filter((k) => old[k] !== port[k]);
  if (differs.length === 0) match++;
  else console.log(`DIFF ${name}: ${differs.join(", ")} (exit ${old.code} vs ${port.code})`);
}
rmSync(scratch, { recursive: true });
console.log(`MATCH ${match}/${inputs.length}`);
process.exit(match === inputs.length ? 0 : 1);
