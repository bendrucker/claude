// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and compares stderr, then stdout after the
// header line, whose timestamp differs on every run, then the exit status.
// Mismatches group by fingerprint: the first differing line with its digits
// masked, or both statuses unmasked when only the exit differs. A mismatch
// counts as signed off when harness/exempt.json lists its fingerprint for that log.
import { readdirSync } from "node:fs";

type Exemption = { fingerprint: string; logs: string[]; note: string };
const exemptions: Exemption[] = await Bun.file("harness/exempt.json").json();
const run = (side: string, log: string) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, log], { stdout: "pipe", stderr: "pipe" });
  // latin1 keeps bytes that are not valid UTF-8 distinct.
  const [stdout, stderr] = [proc.stdout, proc.stderr].map((out) => out.toString("latin1").trimEnd().split("\n"));
  return [...stderr.filter(Boolean).map((line) => `stderr: ${line}`), ...stdout.slice(1)];
};

const logs = readdirSync("harness/corpus").filter((f) => f.endsWith(".log")).toSorted();
let match = 0;
const exempted = new Map<Exemption, number>();
const open = new Map<string, string[]>();
for (const name of logs) {
  const [old, port] = [run("old", `harness/corpus/${name}`), run("new", `harness/corpus/${name}`)];
  const at = Array.from({ length: Math.max(old.length, port.length) }).findIndex((_, i) => old[i] !== port[i]);
  if (at === -1) {
    match++;
    continue;
  }
  const isExit = (line?: string) => /^exit \d+$/.test(line ?? "");
  const fingerprint = isExit(old[at]) && isExit(port[at]) ? `${old[at]} -> ${port[at]}` : (old[at] ?? port[at]).replace(/\d+/g, "N");
  const exemption = exemptions.find((e) => e.fingerprint === fingerprint && e.logs.includes(name));
  if (exemption) exempted.set(exemption, (exempted.get(exemption) ?? 0) + 1);
  else open.set(fingerprint, [...(open.get(fingerprint) ?? []), name]);
}
for (const [fingerprint, names] of open) console.log(`OPEN ${JSON.stringify(fingerprint)}: ${names.join(", ")}`);
for (const [{ fingerprint, note }, count] of exempted) console.log(`exempt ${JSON.stringify(fingerprint)} x${count}: ${note}`);
console.log(`MATCH ${match}/${logs.length}, ${[...exempted.values()].reduce((a, b) => a + b, 0)} exempt, ${open.size} open`);
process.exit(open.size ? 1 : 0);
