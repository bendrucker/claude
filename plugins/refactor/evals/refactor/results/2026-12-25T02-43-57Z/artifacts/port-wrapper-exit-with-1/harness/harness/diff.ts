// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and compares exit status, stderr, and
// stdout with the header's timestamp masked. Mismatches group by fingerprint:
// the exit statuses if they differ, else the first differing line with its
// digits masked. An entry in harness/exempt.json signs off one fingerprint on
// one log, so the same kind of difference on another log stays open.
import { readdirSync } from "node:fs";

const exempt = new Map<string, string>(
  (await Bun.file("harness/exempt.json").json()).map((e: { fingerprint: string; log: string; note: string }) => [`${e.log}: ${e.fingerprint}`, e.note]),
);
const run = (side: string, log: string) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, log], { stdout: "pipe", stderr: "pipe" });
  const stdout = proc.stdout.toString("latin1").replace(/^(# digest of .* at )\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/m, "$1<time>");
  return { code: proc.exitCode, lines: [...proc.stderr.toString("latin1").split("\n").map((l) => `stderr: ${l}`), ...stdout.split("\n")] };
};

const logs = readdirSync("harness/corpus").filter((f) => f.endsWith(".log")).toSorted();
let match = 0;
const exempted: string[] = [];
const open = new Map<string, string[]>();
for (const name of logs) {
  const [old, port] = [run("old", `harness/corpus/${name}`), run("new", `harness/corpus/${name}`)];
  const fingerprints: string[] = [];
  if (old.code !== port.code) fingerprints.push(`exit ${old.code} -> ${port.code}`);
  const length = Math.max(old.lines.length, port.lines.length);
  const at = Array.from({ length }, (_, i) => i).find((i) => old.lines[i] !== port.lines[i]);
  if (at !== undefined) fingerprints.push((old.lines[at] ?? port.lines[at]).replace(/\d+/g, "N"));
  if (fingerprints.length === 0) {
    match++;
    continue;
  }
  const unsigned = fingerprints.filter((f) => !exempt.has(`${name}: ${f}`));
  if (unsigned.length === 0) exempted.push(...fingerprints.map((f) => `${name}: ${f}`));
  for (const f of unsigned) open.set(f, [...(open.get(f) ?? []), name]);
}
for (const [fingerprint, names] of open) console.log(`OPEN ${JSON.stringify(fingerprint)}: ${names.join(", ")}`);
for (const key of exempted) console.log(`exempt ${key}: ${exempt.get(key)}`);
console.log(`MATCH ${match}/${logs.length}, ${exempted.length} exempt, ${open.size} open`);
process.exit(open.size ? 1 : 0);
