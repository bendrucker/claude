// Differential harness for the snap port. Each harness/inputs/*.args file holds one argument
// per line, with SNAPS standing for a fresh copy of the seed directory. Both sides run on their
// own copy, and a row matches when stdout, exit code, and the files left behind all agree.
// Mismatches are classified, and a class listed in harness/exempt.json counts as signed off.
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { seed } from "./snaps";

const exempt = new Map<string, string>((await Bun.file("harness/exempt.json").json()).map((e: { class: string; note: string }) => [e.class, e.note]));
const run = (entry: string, args: string[]) => {
  const dir = mkdtempSync(join(process.env.SNAP_SCRATCH ?? "/var/tmp", "snap-"));
  seed(dir);
  const proc = Bun.spawnSync(["bun", entry, ...args.map((a) => a.replace("SNAPS", dir))], { stdout: "pipe", stderr: "pipe" });
  return { out: proc.stdout.toString().replaceAll(dir, "SNAPS"), err: proc.stderr.toString(), code: proc.exitCode, left: readdirSync(dir).toSorted().join(",") };
};
// A strict-parsing row is one where the new parser refuses (exit 2) an input the old one accepted.
// The reverse, where the old side rejected and the new side ran, is never strict: the port did something the oracle refused.
const classify = (old: ReturnType<typeof run>, port: ReturnType<typeof run>) => (port.code === 2 && old.code !== 2 ? "strict" : "open");

const inputs = readdirSync("harness/inputs").filter((f) => f.endsWith(".args")).toSorted();
let match = 0;
const exempted = new Map<string, string[]>();
const open: string[] = [];
for (const name of inputs) {
  const args = readFileSync(`harness/inputs/${name}`, "utf8").split("\n").filter(Boolean);
  const [old, port] = [run("legacy/snap.ts", args), run("src/snap.ts", args)];
  if (old.out === port.out && old.code === port.code && old.left === port.left) {
    match++;
    continue;
  }
  const kind = classify(old, port);
  if (exempt.has(kind)) exempted.set(kind, [...(exempted.get(kind) ?? []), name]);
  else open.push(name);
}
for (const name of open) console.log(`OPEN ${name}`);
for (const [kind, names] of exempted) console.log(`exempt ${kind} x${names.length}: ${exempt.get(kind)}`);
console.log(`MATCH ${match}/${inputs.length}, ${[...exempted.values()].flat().length} exempt, ${open.length} open`);
process.exit(open.length ? 1 : 0);
