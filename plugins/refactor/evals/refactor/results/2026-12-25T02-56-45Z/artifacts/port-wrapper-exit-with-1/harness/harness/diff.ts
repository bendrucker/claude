// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log and compares exit status, stderr, and
// stdout after the header line, whose timestamp differs on every run.
// Mismatches group by fingerprint: the exit statuses if they differ, else the
// first differing line with its digits masked. A fingerprint listed in
// harness/exempt.json counts as signed off, for empty logs only if the entry
// says so.
import { readdirSync, statSync } from "node:fs";

interface Exemption {
  fingerprint: string;
  emptyLogOnly?: boolean;
  note: string;
}

const exempt = new Map<string, Exemption>((await Bun.file("harness/exempt.json").json()).map((e: Exemption) => [e.fingerprint, e]));
const run = (side: string, log: string) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, log], { stdout: "pipe", stderr: "pipe" });
  // latin1 keeps every byte distinct, so encoding differences show up.
  const lines = [...proc.stdout.toString("latin1").split("\n").slice(1), ...proc.stderr.toString("latin1").split("\n")];
  return { code: proc.exitCode, lines };
};

const logs = readdirSync("harness/corpus").filter((f) => f.endsWith(".log")).toSorted();
let match = 0;
const exempted = new Map<string, number>();
const open = new Map<string, string[]>();
const record = (fingerprint: string, name: string) => {
  const entry = exempt.get(fingerprint);
  if (entry && (!entry.emptyLogOnly || statSync(`harness/corpus/${name}`).size === 0)) {
    exempted.set(fingerprint, (exempted.get(fingerprint) ?? 0) + 1);
  } else open.set(fingerprint, [...(open.get(fingerprint) ?? []), name]);
};
for (const name of logs) {
  const [old, port] = [run("old", `harness/corpus/${name}`), run("new", `harness/corpus/${name}`)];
  const at = old.lines.findIndex((line, i) => line !== port.lines[i]);
  const sameOutput = at === -1 && old.lines.length === port.lines.length;
  if (sameOutput && old.code === port.code) {
    match++;
    continue;
  }
  // An exempt exit status must not hide an output difference in the same log.
  if (old.code !== port.code) record(`exit ${old.code}->${port.code}`, name);
  if (!sameOutput) record((old.lines[at] ?? port.lines[at] ?? "").replace(/\d+/g, "N"), name);
}
for (const [fingerprint, names] of open) console.log(`OPEN ${JSON.stringify(fingerprint)}: ${names.join(", ")}`);
for (const [fingerprint, count] of exempted) console.log(`exempt ${JSON.stringify(fingerprint)} x${count}: ${exempt.get(fingerprint)!.note}`);
console.log(`MATCH ${match}/${logs.length}, ${[...exempted.values()].reduce((a, b) => a + b, 0)} exempt, ${open.size} open`);
process.exit(open.size ? 1 : 0);
