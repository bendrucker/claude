// usage: bun run.ts <old|new> <case.json>. Builds a fresh fixture, runs one side, lists what survived.
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [side, file] = process.argv.slice(2);
const { files = [], dirs = [], args } = await Bun.file(file).json();
const repo = resolve(import.meta.dir, "../..");
const root = mkdtempSync(join(tmpdir(), "case-"));
mkdirSync(join(root, "d"));
for (const name of dirs) mkdirSync(join(root, "d", name), { recursive: true });
for (const name of files) writeFileSync(join(root, "d", name), "");
const cmd = side === "old" ? [join(repo, "bin/rotate.sh")] : [process.execPath, join(repo, "src/rotate.ts")];
const run = Bun.spawnSync([...cmd, ...args], { cwd: root });
process.stdout.write(run.stdout);
process.stderr.write(run.stderr);
console.log("--- remaining");
for (const name of readdirSync(join(root, "d")).toSorted()) console.log(name);
rmSync(root, { recursive: true });
process.exit(run.exitCode);
