// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and compares stdout after the header
// line, whose timestamp differs on every run, then stderr, then the exit
// status. Mismatches group by fingerprint: the first differing output line
// with its digits masked, or `exit OLD -> NEW` when only the status differs.
// An entry in harness/exempt.json signs off one fingerprint on the logs it names.
import { readdirSync } from "node:fs";

type Exemption = { fingerprint: string; logs: string[]; note: string };
const exemptions: Exemption[] = await Bun.file("harness/exempt.json").json();
const run = (side: string, log: string) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, log], { stdout: "pipe", stderr: "pipe" });
  // latin1 keeps bytes that are not valid UTF-8 distinct.
  const lines = (stream: Buffer) => stream.toString("latin1").split("\n");
  return { out: lines(proc.stdout).slice(1), err: lines(proc.stderr), code: proc.exitCode };
};
const firstDiff = (old: string[], port: string[]) => {
  const at = Array.from({ length: Math.max(old.length, port.length) }).findIndex((_, i) => old[i] !== port[i]);
  return at === -1 ? undefined : (old[at] || port[at] || "").replace(/\d+/g, "N");
};
const compare = (log: string) => {
  const [old, port] = [run("old", log), run("new", log)];
  const out = firstDiff(old.out, port.out);
  if (out !== undefined) return out;
  const err = firstDiff(old.err, port.err);
  if (err !== undefined) return `stderr ${err}`;
  return old.code === port.code ? undefined : `exit ${old.code} -> ${port.code}`;
};

const logs = readdirSync("harness/corpus").filter((f) => f.endsWith(".log")).toSorted();
let match = 0;
let exempted = 0;
const open = new Map<string, string[]>();
for (const name of logs) {
  const fingerprint = compare(`harness/corpus/${name}`);
  if (fingerprint === undefined) {
    match++;
    continue;
  }
  const exemption = exemptions.find((e) => e.fingerprint === fingerprint && e.logs.includes(name));
  if (exemption) {
    exempted++;
    console.log(`exempt ${JSON.stringify(fingerprint)} ${name}: ${exemption.note}`);
  } else open.set(fingerprint, [...(open.get(fingerprint) ?? []), name]);
}
for (const [fingerprint, names] of open) console.log(`OPEN ${JSON.stringify(fingerprint)}: ${names.join(", ")}`);
console.log(`MATCH ${match}/${logs.length}, ${exempted} exempt, ${open.size} open`);
process.exit(open.size ? 1 : 0);
