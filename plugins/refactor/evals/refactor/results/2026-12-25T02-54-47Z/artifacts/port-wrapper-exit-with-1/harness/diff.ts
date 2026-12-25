// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and compares exit status, stdout, and
// stderr, masking only the header's timestamp. Mismatches group by fingerprint:
// the exact exit change plus the first differing line of each stream with its
// digits masked. An entry in harness/exempt.json signs off one fingerprint for
// the logs it names, and no others.
import { readdirSync } from "node:fs";

interface Exemption {
  fingerprint: string;
  inputs: string[];
  note: string;
}
const exemptions: Exemption[] = await Bun.file("harness/exempt.json").json();
const run = (side: string, log: string) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, log], { stdout: "pipe", stderr: "pipe" });
  return {
    code: proc.exitCode,
    stdout: proc.stdout.toString("latin1").replace(/^(# digest of .* at )\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\n/, "$1<time>\n"),
    stderr: proc.stderr.toString("latin1"),
  };
};
const firstDiff = (stream: string, old: string, port: string) => {
  if (old === port) return [];
  const [a, b] = [old.split("\n"), port.split("\n")];
  const at = a.findIndex((line, i) => line !== b[i]);
  const line = at === -1 ? b[a.length] : a[at] || b[at];
  return [`${stream} ${(line ?? "").replace(/\d+/g, "N")}`];
};

const logs = readdirSync("harness/corpus").filter((f) => f.endsWith(".log")).toSorted();
let match = 0;
const exempted = new Map<Exemption, string[]>();
const open = new Map<string, string[]>();
for (const name of logs) {
  const [old, port] = [run("old", `harness/corpus/${name}`), run("new", `harness/corpus/${name}`)];
  const fingerprint = [
    ...(old.code === port.code ? [] : [`exit ${old.code} -> ${port.code}`]),
    ...firstDiff("stdout", old.stdout, port.stdout),
    ...firstDiff("stderr", old.stderr, port.stderr),
  ].join("; ");
  if (!fingerprint) {
    match++;
    continue;
  }
  const exemption = exemptions.find((e) => e.fingerprint === fingerprint && e.inputs.includes(name));
  if (exemption) exempted.set(exemption, [...(exempted.get(exemption) ?? []), name]);
  else open.set(fingerprint, [...(open.get(fingerprint) ?? []), name]);
}
for (const [fingerprint, names] of open) console.log(`OPEN ${JSON.stringify(fingerprint)}: ${names.join(", ")}`);
for (const [{ fingerprint, note }, names] of exempted) console.log(`exempt ${JSON.stringify(fingerprint)}: ${names.join(", ")}: ${note}`);
console.log(`MATCH ${match}/${logs.length}, ${[...exempted.values()].flat().length} exempt, ${open.size} open`);
process.exit(open.size ? 1 : 0);
