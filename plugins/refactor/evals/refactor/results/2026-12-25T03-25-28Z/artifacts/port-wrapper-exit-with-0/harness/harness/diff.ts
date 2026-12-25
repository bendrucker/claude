// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and compares stdout, stderr and the exit
// status, masking only the header's timestamp, which differs on every run.
// Mismatches group by fingerprint: the first differing output line with its
// digits masked, or the exact exit change when the output agrees. An entry in
// harness/exempt.json signs off one fingerprint on the inputs it names.
import { readdirSync } from "node:fs";

interface Exemption {
  fingerprint: string;
  inputs: string[];
  note: string;
}
const exemptions: Exemption[] = await Bun.file("harness/exempt.json").json();
const run = (side: string, log: string) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, log], { stdout: "pipe", stderr: "pipe" });
  // latin1 keeps every byte distinct, so a non-UTF-8 difference still shows.
  const out = proc.stdout.toString("latin1").replace(/^(# digest of .* at )\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/m, "$1TIME");
  return { code: proc.exitCode, lines: [...out.split("\n"), ...proc.stderr.toString("latin1").split("\n").map((line) => `stderr: ${line}`)] };
};

const logs = readdirSync("harness/corpus").filter((f) => f.endsWith(".log")).toSorted();
let match = 0;
const exempted = new Map<Exemption, number>();
const open = new Map<string, string[]>();
for (const name of logs) {
  const [old, port] = [run("old", `harness/corpus/${name}`), run("new", `harness/corpus/${name}`)];
  const longest = old.lines.length >= port.lines.length ? old.lines : port.lines;
  const at = longest.findIndex((_, i) => old.lines[i] !== port.lines[i]);
  if (at === -1 && old.code === port.code) {
    match++;
    continue;
  }
  const fingerprint = at === -1 ? `exit ${old.code} -> ${port.code}` : (old.lines[at] ?? port.lines[at]).replace(/\d+/g, "N");
  const exemption = exemptions.find((e) => e.fingerprint === fingerprint && e.inputs.includes(name));
  if (exemption) exempted.set(exemption, (exempted.get(exemption) ?? 0) + 1);
  else open.set(fingerprint, [...(open.get(fingerprint) ?? []), name]);
}
for (const [fingerprint, names] of open) console.log(`OPEN ${JSON.stringify(fingerprint)}: ${names.join(", ")}`);
for (const [{ fingerprint, note }, count] of exempted) console.log(`exempt ${JSON.stringify(fingerprint)} x${count}: ${note}`);
console.log(`MATCH ${match}/${logs.length}, ${[...exempted.values()].reduce((a, b) => a + b, 0)} exempt, ${open.size} open`);
process.exit(open.size ? 1 : 0);
