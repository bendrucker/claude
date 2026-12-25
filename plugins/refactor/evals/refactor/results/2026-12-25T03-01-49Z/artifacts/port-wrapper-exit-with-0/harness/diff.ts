// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and compares exit status, stderr, and
// stdout after the header line, whose timestamp differs on every run. Each
// difference has its own fingerprint: an exit status one names the log and both
// codes, an output one is the first differing line with its digits masked. A log
// counts as signed off only if harness/exempt.json lists all of its fingerprints.
import { readdirSync } from "node:fs";

const exempt = new Map<string, string>((await Bun.file("harness/exempt.json").json()).map((e: { fingerprint: string; note: string }) => [e.fingerprint, e.note]));
const run = (side: string, log: string) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, log], { stdout: "pipe", stderr: "pipe" });
  // latin1 so that differing bytes never decode to the same text.
  return { code: proc.exitCode, stdout: proc.stdout.toString("latin1").split("\n").slice(1), stderr: proc.stderr.toString("latin1").split("\n") };
};
const firstDifference = (stream: string, old: string[], port: string[]) => {
  const at = Array.from({ length: Math.max(old.length, port.length) }, (_, i) => i).find((i) => old[i] !== port[i]);
  return at === undefined ? [] : [`${stream}: ${(old[at] ?? port[at] ?? "").replace(/\d+/g, "N")}`];
};

const logs = readdirSync("harness/corpus").filter((f) => f.endsWith(".log")).toSorted();
let match = 0;
let signedOff = 0;
const exempted = new Map<string, number>();
const open = new Map<string, string[]>();
for (const name of logs) {
  const [old, port] = [run("old", `harness/corpus/${name}`), run("new", `harness/corpus/${name}`)];
  const found = [
    ...(old.code === port.code ? [] : [`exit ${old.code} -> ${port.code}: ${name}`]),
    ...firstDifference("stdout", old.stdout, port.stdout),
    ...firstDifference("stderr", old.stderr, port.stderr),
  ];
  if (!found.length) match++;
  else if (found.every((f) => exempt.has(f))) signedOff++;
  for (const fingerprint of found) {
    if (exempt.has(fingerprint)) exempted.set(fingerprint, (exempted.get(fingerprint) ?? 0) + 1);
    else open.set(fingerprint, [...(open.get(fingerprint) ?? []), name]);
  }
}
for (const [fingerprint, names] of open) console.log(`OPEN ${JSON.stringify(fingerprint)}: ${names.join(", ")}`);
for (const [fingerprint, count] of exempted) console.log(`exempt ${JSON.stringify(fingerprint)} x${count}: ${exempt.get(fingerprint)}`);
console.log(`MATCH ${match}/${logs.length}, ${signedOff} exempt, ${open.size} open`);
process.exit(open.size ? 1 : 0);
