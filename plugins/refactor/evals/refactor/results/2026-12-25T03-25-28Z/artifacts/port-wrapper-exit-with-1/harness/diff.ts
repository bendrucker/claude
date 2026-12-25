// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and on a missing one, and compares exit
// code, stdout, and stderr. Only the header's timestamp is masked, since it
// differs on every run. Differences group by fingerprint: the exact exit
// codes, or the first differing line with its digits masked. An entry in
// harness/exempt.json signs off one fingerprint for the logs it names.
import { readdirSync } from "node:fs";

interface Exemption {
  fingerprint: string;
  logs: string[];
  note: string;
}
const exemptions: Exemption[] = await Bun.file("harness/exempt.json").json();
const run = (side: string, log: string) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, log], { stdout: "pipe", stderr: "pipe" });
  // latin1 keeps bytes that are not valid UTF-8 distinct.
  const stdout = proc.stdout.toString("latin1").replace(/^(# digest of .* at )\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/m, "$1<time>");
  return { code: proc.exitCode, stdout, stderr: proc.stderr.toString("latin1") };
};
const firstDifference = (stream: string, old: string, port: string) => {
  if (old === port) return [];
  const [a, b] = [old.split("\n"), port.split("\n")];
  const at = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => i).find((i) => a[i] !== b[i]) ?? 0;
  return [`${stream} ${(a[at] || b[at] || "").replace(/\d+/g, "N")}`];
};

const logs = [...readdirSync("harness/corpus").filter((f) => f.endsWith(".log")).toSorted(), "missing"];
let match = 0;
let exemptLogs = 0;
const exempted = new Map<string, string[]>();
const open = new Map<string, string[]>();
for (const name of logs) {
  const [old, port] = [run("old", `harness/corpus/${name}`), run("new", `harness/corpus/${name}`)];
  const differences = [
    ...(old.code === port.code ? [] : [`exit ${old.code} -> ${port.code}`]),
    ...firstDifference("stdout", old.stdout, port.stdout),
    ...firstDifference("stderr", old.stderr, port.stderr),
  ];
  if (!differences.length) {
    match++;
    continue;
  }
  const isExempt = (fingerprint: string) => exemptions.some((e) => e.fingerprint === fingerprint && e.logs.includes(name));
  if (differences.every(isExempt)) exemptLogs++;
  for (const fingerprint of differences) {
    const group = isExempt(fingerprint) ? exempted : open;
    group.set(fingerprint, [...(group.get(fingerprint) ?? []), name]);
  }
}
for (const [fingerprint, names] of open) console.log(`OPEN ${JSON.stringify(fingerprint)}: ${names.join(", ")}`);
for (const [fingerprint, names] of exempted) {
  console.log(`exempt ${JSON.stringify(fingerprint)}: ${names.join(", ")}: ${exemptions.find((e) => e.fingerprint === fingerprint)?.note}`);
}
console.log(`MATCH ${match}/${logs.length}, ${exemptLogs} exempt, ${open.size} open`);
process.exit(open.size ? 1 : 0);
