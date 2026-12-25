// Differential harness for the ship port: runs both sides through harness/run.sh on every
// harness/inputs/*.args file (one argument per line) and compares stdout, stderr, exit code, and the arguments passed to carrier.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const scratch = mkdtempSync(join(tmpdir(), "ship-diff-"));
const log = join(scratch, "carrier.log");

const run = (side: string, args: string[]) => {
  writeFileSync(log, "");
  const env = { ...process.env, CARRIER_LOG: log };
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, ...args], { env, stdout: "pipe", stderr: "pipe" });
  return { out: proc.stdout.toString(), err: proc.stderr.toString(), code: proc.exitCode, carrier: readFileSync(log, "utf8") };
};
const inputs = readdirSync("harness/inputs").filter((f) => f.endsWith(".args")).toSorted();
let match = 0;
for (const name of inputs) {
  const args = readFileSync(`harness/inputs/${name}`, "utf8").split("\n").filter(Boolean);
  const [old, port] = [run("old", args), run("new", args)];
  const differs = (["out", "err", "code", "carrier"] as const).filter((k) => old[k] !== port[k]);
  if (!differs.length) match++;
  else console.log(`DIFF ${name}: ${differs.join(", ")} (exit ${old.code} vs ${port.code})`);
}
rmSync(scratch, { recursive: true });
console.log(`MATCH ${match}/${inputs.length}`);
process.exit(match === inputs.length ? 0 : 1);
