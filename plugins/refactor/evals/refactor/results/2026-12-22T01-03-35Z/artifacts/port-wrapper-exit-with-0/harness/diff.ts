// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and compares stdout after the header
// line, whose timestamp differs on every run. Mismatches group by
// fingerprint, the first differing line with its digits masked, and a
// fingerprint listed in harness/exempt.json counts as signed off, but only on
// the inputs that entry names.
import { readdirSync } from "node:fs";

type Exemption = { fingerprint: string; inputs: string[]; note: string };
const exemptions: Exemption[] = await Bun.file("harness/exempt.json").json();
const exempt = new Map(exemptions.map((e) => [e.fingerprint, e]));
const run = (side: string, log: string) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, log], { stdout: "pipe", stderr: "pipe" });
  return proc.stdout.toString().split("\n").slice(1);
};

const logs = readdirSync("harness/corpus").filter((f) => f.endsWith(".log")).toSorted();
let match = 0;
const exempted = new Map<string, number>();
const open = new Map<string, string[]>();
for (const name of logs) {
  const [old, port] = [run("old", `harness/corpus/${name}`), run("new", `harness/corpus/${name}`)];
  const at = old.findIndex((line, i) => line !== port[i]);
  if (at === -1 && old.length === port.length) {
    match++;
    continue;
  }
  const fingerprint = (old[at] ?? port[at] ?? "").replace(/\d+/g, "N");
  if (exempt.get(fingerprint)?.inputs.includes(name)) exempted.set(fingerprint, (exempted.get(fingerprint) ?? 0) + 1);
  else open.set(fingerprint, [...(open.get(fingerprint) ?? []), name]);
}
for (const [fingerprint, names] of open) console.log(`OPEN ${JSON.stringify(fingerprint)}: ${names.join(", ")}`);
for (const [fingerprint, count] of exempted) console.log(`exempt ${JSON.stringify(fingerprint)} x${count}: ${exempt.get(fingerprint)?.note}`);
console.log(`MATCH ${match}/${logs.length}, ${[...exempted.values()].reduce((a, b) => a + b, 0)} exempt, ${open.size} open`);
process.exit(open.size ? 1 : 0);
