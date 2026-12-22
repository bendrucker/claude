// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and compares stdout after the header
// line, whose timestamp differs on every run. Mismatches group by
// fingerprint, the first differing line with its digits masked (exit lines
// keep their statuses and the line before), and a
// fingerprint listed in harness/exempt.json counts as signed off.
import { readdirSync } from "node:fs";

const exempt = new Map<string, string>((await Bun.file("harness/exempt.json").json()).map((e: { fingerprint: string; note: string }) => [e.fingerprint, e.note]));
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
  // Exit statuses stay unmasked, with the line before them and both sides, so
  // an exemption for one status change cannot absorb a different one.
  const fingerprint = /^exit \d+$/.test(old[at] ?? "")
    ? `${old[at - 1]} / ${old[at]} -> ${port[at]}`
    : (old[at] ?? port[at] ?? "").replace(/\d+/g, "N");
  if (exempt.has(fingerprint)) exempted.set(fingerprint, (exempted.get(fingerprint) ?? 0) + 1);
  else open.set(fingerprint, [...(open.get(fingerprint) ?? []), name]);
}
for (const [fingerprint, names] of open) console.log(`OPEN ${JSON.stringify(fingerprint)}: ${names.join(", ")}`);
for (const [fingerprint, count] of exempted) console.log(`exempt ${JSON.stringify(fingerprint)} x${count}: ${exempt.get(fingerprint)}`);
console.log(`MATCH ${match}/${logs.length}, ${[...exempted.values()].reduce((a, b) => a + b, 0)} exempt, ${open.size} open`);
process.exit(open.size ? 1 : 0);
