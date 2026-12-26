// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and compares exit code, stdout and stderr
// separately, masking only the header timestamp. Output mismatches group by
// fingerprint, the first differing line with its digits masked; exit codes are
// kept verbatim so different changes never share a fingerprint. A log and
// fingerprint pair listed in harness/exempt.json counts as signed off.
import { readdirSync } from "node:fs";

interface Exemption {
  log: string;
  fingerprint: string;
  note: string;
}

const exemptions: Exemption[] = await Bun.file("harness/exempt.json").json();
const run = (side: string, log: string) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, log], { stdout: "pipe", stderr: "pipe" });
  return {
    code: proc.exitCode,
    // latin1 keeps the comparison byte-exact.
    stdout: proc.stdout.toString("latin1").replace(/^(# digest of .* at )\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/m, "$1<time>"),
    stderr: proc.stderr.toString("latin1"),
  };
};
const firstDifference = (old: string, port: string) => {
  const [a, b] = [old.split("\n"), port.split("\n")];
  const at = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => i).find((i) => a[i] !== b[i]) ?? 0;
  return (a[at] || b[at] || "").replace(/\d+/g, "N");
};

const logs = readdirSync("harness/corpus").filter((f) => f.endsWith(".log")).toSorted();
let match = 0;
let exempted = 0;
const open = new Map<string, string[]>();
for (const name of logs) {
  const [old, port] = [run("old", `harness/corpus/${name}`), run("new", `harness/corpus/${name}`)];
  const found: string[] = [];
  if (old.code !== port.code) found.push(`exit ${old.code}→${port.code}`);
  for (const stream of ["stdout", "stderr"] as const) {
    if (old[stream] !== port[stream]) found.push(`${stream} ${firstDifference(old[stream], port[stream])}`);
  }
  if (found.length === 0) {
    match++;
    continue;
  }
  const unsigned = found.filter((fingerprint) => !exemptions.some((e) => e.log === name && e.fingerprint === fingerprint));
  for (const fingerprint of unsigned) open.set(fingerprint, [...(open.get(fingerprint) ?? []), name]);
  if (unsigned.length === 0) {
    exempted++;
    for (const e of exemptions.filter((e) => e.log === name && found.includes(e.fingerprint))) console.log(`exempt ${JSON.stringify(e.fingerprint)} ${name}: ${e.note}`);
  }
}
for (const [fingerprint, names] of open) console.log(`OPEN ${JSON.stringify(fingerprint)}: ${names.join(", ")}`);
console.log(`MATCH ${match}/${logs.length}, ${exempted} exempt, ${open.size} open`);
process.exit(open.size ? 1 : 0);
