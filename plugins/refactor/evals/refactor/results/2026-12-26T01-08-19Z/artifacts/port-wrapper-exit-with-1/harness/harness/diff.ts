// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and compares exit status, stdout, and
// stderr, with only the header's timestamp masked. Mismatches group by
// fingerprint: the exit statuses, or the stream and its first differing line
// with digits masked. An entry in harness/exempt.json signs off a fingerprint
// for the inputs it names and no others.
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
    // Latin-1 keeps bytes that are not valid UTF-8 distinct.
    stdout: proc.stdout.toString("latin1").replace(/^(# digest of .* at )\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/m, "$1<time>"),
    stderr: proc.stderr.toString("latin1"),
  };
};

/** Every way the two runs differ, so an exempt exit status cannot hide a difference in output. */
const differences = (old: ReturnType<typeof run>, port: ReturnType<typeof run>) => {
  const found: string[] = [];
  if (old.code !== port.code) found.push(`exit ${old.code} -> ${port.code}`);
  for (const stream of ["stdout", "stderr"] as const) {
    if (old[stream] === port[stream]) continue;
    const [a, b] = [old[stream].split("\n"), port[stream].split("\n")];
    const at = Array.from({ length: Math.max(a.length, b.length) }).findIndex((_, i) => a[i] !== b[i]);
    found.push(`${stream} ${(a[at] || b[at] || "").replace(/\d+/g, "N")}`);
  }
  return found;
};

const logs = readdirSync("harness/corpus").filter((f) => f.endsWith(".log")).toSorted();
let match = 0;
let exempted = 0;
const open = new Map<string, string[]>();
for (const name of logs) {
  const found = differences(run("old", `harness/corpus/${name}`), run("new", `harness/corpus/${name}`));
  if (found.length === 0) {
    match++;
    continue;
  }
  let signedOff = true;
  for (const fingerprint of found) {
    const exemption = exemptions.find((e) => e.fingerprint === fingerprint && e.inputs.includes(name));
    if (exemption) {
      console.log(`exempt ${JSON.stringify(fingerprint)} ${name}: ${exemption.note}`);
    } else {
      signedOff = false;
      open.set(fingerprint, [...(open.get(fingerprint) ?? []), name]);
    }
  }
  if (signedOff) exempted++;
}
for (const [fingerprint, names] of open) console.log(`OPEN ${JSON.stringify(fingerprint)}: ${names.join(", ")}`);
console.log(`MATCH ${match}/${logs.length}, ${exempted} exempt, ${open.size} open`);
process.exit(open.size ? 1 : 0);
