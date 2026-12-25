// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and compares exit status, stderr, and
// stdout after the header line, whose timestamp differs on every run.
// Mismatches group by fingerprint: the two exit statuses, or the first
// differing line with its digits masked. An entry in harness/exempt.json signs
// off one fingerprint on one input.
import { readdirSync } from "node:fs";

interface Exemption {
  input: string;
  fingerprint: string;
  note: string;
}

const exemptions: Exemption[] = await Bun.file("harness/exempt.json").json();
const run = (side: string, log: string) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, log], { stdout: "pipe", stderr: "pipe" });
  // latin1 keeps bytes that are not valid UTF-8 distinct.
  return { code: proc.exitCode, stdout: proc.stdout.toString("latin1").split("\n").slice(1), stderr: proc.stderr.toString("latin1").split("\n") };
};
const lineDiff = (stream: string, old: string[], port: string[]) => {
  for (let i = 0; i < Math.max(old.length, port.length); i++) {
    if (old[i] !== port[i]) return [`${stream} ${(old[i] || port[i] || "").replace(/\d+/g, "N")}`];
  }
  return [];
};

const logs = readdirSync("harness/corpus").filter((f) => f.endsWith(".log")).toSorted();
let match = 0;
let exempted = 0;
const open = new Map<string, string[]>();
for (const name of logs) {
  const [old, port] = [run("old", `harness/corpus/${name}`), run("new", `harness/corpus/${name}`)];
  const fingerprints = [
    ...(old.code === port.code ? [] : [`exit ${old.code} -> ${port.code}`]),
    ...lineDiff("stdout", old.stdout, port.stdout),
    ...lineDiff("stderr", old.stderr, port.stderr),
  ];
  if (fingerprints.length === 0) {
    match++;
    continue;
  }
  let signedOff = true;
  for (const fingerprint of fingerprints) {
    const exemption = exemptions.find((e) => e.input === name && e.fingerprint === fingerprint);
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
