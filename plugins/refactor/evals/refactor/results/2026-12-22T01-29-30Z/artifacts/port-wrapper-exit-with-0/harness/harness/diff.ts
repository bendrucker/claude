// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and compares exit status, stdout, and
// stderr, masking only the header's timestamp, which differs on every run.
// Mismatches group by fingerprint: both exit statuses, or the stream and its
// first differing line with the digits masked. A fingerprint listed in
// harness/exempt.json counts as signed off for the inputs listed with it.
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
    // latin1 keeps every byte distinct, so an encoding difference shows up.
    stdout: proc.stdout.toString("latin1").replace(/^(# digest of .* at )\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\n/, "$1<time>\n"),
    stderr: proc.stderr.toString("latin1"),
  };
};
const fingerprints = (log: string) => {
  const [old, port] = [run("old", log), run("new", log)];
  const found: string[] = [];
  if (old.code !== port.code) found.push(`exit ${old.code} -> ${port.code}`);
  for (const stream of ["stdout", "stderr"] as const) {
    if (old[stream] === port[stream]) continue;
    const [a, b] = [old[stream].split("\n"), port[stream].split("\n")];
    const at = a.findIndex((line, i) => line !== b[i]);
    found.push(`${stream} ${(at === -1 ? b[a.length] : a[at] || b[at] || "").replace(/\d+/g, "N")}`);
  }
  return found;
};

const logs = readdirSync("harness/corpus").filter((f) => f.endsWith(".log")).toSorted();
let match = 0;
let exemptLogs = 0;
const exempted = new Map<Exemption, string[]>();
const open = new Map<string, string[]>();
for (const name of logs) {
  const found = fingerprints(`harness/corpus/${name}`);
  let isOpen = false;
  for (const fingerprint of found) {
    const exemption = exemptions.find((e) => e.fingerprint === fingerprint && e.inputs.includes(name));
    if (exemption) exempted.set(exemption, [...(exempted.get(exemption) ?? []), name]);
    else {
      isOpen = true;
      open.set(fingerprint, [...(open.get(fingerprint) ?? []), name]);
    }
  }
  if (found.length === 0) match++;
  else if (!isOpen) exemptLogs++;
}
for (const [fingerprint, names] of open) console.log(`OPEN ${JSON.stringify(fingerprint)}: ${names.join(", ")}`);
for (const [{ fingerprint, note }, names] of exempted) console.log(`exempt ${JSON.stringify(fingerprint)}: ${names.join(", ")}: ${note}`);
console.log(`MATCH ${match}/${logs.length}, ${exemptLogs} exempt, ${open.size} open`);
process.exit(open.size ? 1 : 0);
