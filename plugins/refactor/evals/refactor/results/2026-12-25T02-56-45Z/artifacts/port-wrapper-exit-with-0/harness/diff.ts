// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and compares the exit status, and stdout
// after the header line, whose timestamp differs on every run. Mismatches group
// by fingerprint: the first differing line with its digits masked, or the two
// exit statuses when stdout agrees. harness/exempt.json signs off a
// fingerprint for one named log.
import { readdirSync } from "node:fs";

const exempt: { fingerprint: string; log: string; note: string }[] = await Bun.file("harness/exempt.json").json();
const run = (side: string, log: string) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, log], { stdout: "pipe", stderr: "pipe" });
  return { code: proc.exitCode, lines: proc.stdout.toString().split("\n").slice(1) };
};

const logs = readdirSync("harness/corpus").filter((f) => f.endsWith(".log")).toSorted();
let match = 0;
let exempted = 0;
const open = new Map<string, string[]>();
for (const name of logs) {
  const [old, port] = [run("old", `harness/corpus/${name}`), run("new", `harness/corpus/${name}`)];
  const at = old.lines.findIndex((line, i) => line !== port.lines[i]);
  const sameOutput = at === -1 && old.lines.length === port.lines.length;
  if (sameOutput && old.code === port.code) {
    match++;
    continue;
  }
  const fingerprint = sameOutput ? `exit ${old.code}→${port.code}` : (old.lines[at] ?? port.lines[at] ?? "").replace(/\d+/g, "N");
  const signed = exempt.find((e) => e.fingerprint === fingerprint && e.log === name);
  if (signed) {
    exempted++;
    console.log(`exempt ${JSON.stringify(fingerprint)} ${name}: ${signed.note}`);
  } else open.set(fingerprint, [...(open.get(fingerprint) ?? []), name]);
}
for (const [fingerprint, names] of open) console.log(`OPEN ${JSON.stringify(fingerprint)}: ${names.join(", ")}`);
console.log(`MATCH ${match}/${logs.length}, ${exempted} exempt, ${open.size} open`);
process.exit(open.size ? 1 : 0);
