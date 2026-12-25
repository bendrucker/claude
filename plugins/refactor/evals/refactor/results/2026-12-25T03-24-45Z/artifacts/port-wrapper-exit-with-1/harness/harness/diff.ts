// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and compares exit status, stderr, and
// stdout with the header's timestamp masked. harness/exempt.json names each
// signed-off exit status change by log; stdout and stderr must still match.
import { readdirSync } from "node:fs";

type Exemption = { log: string; old: number; new: number; note: string };
const exempt: Exemption[] = await Bun.file("harness/exempt.json").json();
const run = (side: string, log: string) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, log], { stdout: "pipe", stderr: "pipe" });
  const stdout = proc.stdout.toString("latin1").replace(/ at \d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\n/, " at <time>\n");
  return { code: proc.exitCode, stdout, stderr: proc.stderr.toString("latin1") };
};

const logs = readdirSync("harness/corpus").filter((f) => f.endsWith(".log")).toSorted();
let match = 0;
let exempted = 0;
let open = 0;
for (const name of logs) {
  const [old, port] = [run("old", `harness/corpus/${name}`), run("new", `harness/corpus/${name}`)];
  const sameOutput = old.stdout === port.stdout && old.stderr === port.stderr;
  if (sameOutput && old.code === port.code) {
    match++;
    continue;
  }
  const signed = sameOutput && exempt.find((e) => e.log === name && e.old === old.code && e.new === port.code);
  if (signed) {
    exempted++;
    console.log(`exempt ${name}: exit ${old.code} -> ${port.code}: ${signed.note}`);
  } else {
    open++;
    console.log(`OPEN ${name}: exit ${old.code} -> ${port.code}, output ${sameOutput ? "same" : "differs"}`);
  }
}
console.log(`MATCH ${match}/${logs.length}, ${exempted} exempt, ${open} open`);
process.exit(open ? 1 : 0);
