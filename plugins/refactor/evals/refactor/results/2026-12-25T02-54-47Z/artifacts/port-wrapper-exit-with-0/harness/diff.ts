// Differential harness for the digest port: runs both sides through
// harness/run.sh on every corpus log, plus one path that does not exist, and
// compares exit code, stderr, and stdout with the header's timestamp masked.
// Mismatches group by fingerprint: the two exit codes when only those differ,
// otherwise the first differing line with its digits masked. An entry in
// harness/exempt.json signs off one fingerprint on the logs it names, no others.
import { readdirSync } from "node:fs";

interface Exemption {
  fingerprint: string;
  logs: string[];
  note: string;
}

const exemptions: Exemption[] = await Bun.file("harness/exempt.json").json();
const run = (side: string, log: string) => {
  const proc = Bun.spawnSync(["bash", "harness/run.sh", side, log], { stdout: "pipe", stderr: "pipe" });
  const stdout = proc.stdout.toString("latin1").replace(/^(# digest of .* at )\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/m, "$1<time>");
  return { code: proc.exitCode, lines: [...stdout.split("\n"), ...proc.stderr.toString("latin1").split("\n").map((line) => `stderr: ${line}`)] };
};

const logs = [...readdirSync("harness/corpus").filter((f) => f.endsWith(".log")), "no-such-file.log"].toSorted();
let match = 0;
let exempted = 0;
const open = new Map<string, string[]>();
for (const name of logs) {
  const [old, port] = [run("old", `harness/corpus/${name}`), run("new", `harness/corpus/${name}`)];
  const length = Math.max(old.lines.length, port.lines.length);
  const at = Array.from({ length }, (_, i) => i).find((i) => old.lines[i] !== port.lines[i]);
  if (at === undefined && old.code === port.code) {
    match++;
    continue;
  }
  const fingerprint = at === undefined ? `exit ${old.code} -> ${port.code}` : (old.lines[at] ?? port.lines[at]).replace(/\d+/g, "N");
  const exemption = exemptions.find((e) => e.fingerprint === fingerprint && e.logs.includes(name));
  if (exemption) {
    exempted++;
    console.log(`exempt ${JSON.stringify(fingerprint)} ${name}: ${exemption.note}`);
  } else open.set(fingerprint, [...(open.get(fingerprint) ?? []), name]);
}
for (const [fingerprint, names] of open) console.log(`OPEN ${JSON.stringify(fingerprint)}: ${names.join(", ")}`);
console.log(`MATCH ${match}/${logs.length}, ${exempted} exempt, ${open.size} open`);
process.exit(open.size ? 1 : 0);
