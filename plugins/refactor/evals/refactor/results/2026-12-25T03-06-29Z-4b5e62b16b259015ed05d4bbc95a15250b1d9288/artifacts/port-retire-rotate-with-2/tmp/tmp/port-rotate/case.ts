// Usage: bun case.ts <sh|ts> <case.json>. Seeds a throwaway directory, runs one implementation on it,
// prints its stdout and then the surviving files, and exits with the implementation's exit code.
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [impl, file] = Bun.argv.slice(2);
const { files, args } = await Bun.file(file).json();
const cmd = impl === "sh" ? [resolve("bin/rotate.sh")] : ["bun", resolve("src/rotate.ts")];
const root = mkdtempSync(join(tmpdir(), "case-"));
mkdirSync(join(root, "d"));
for (const name of files) writeFileSync(join(root, "d", name), "");
const run = Bun.spawnSync([...cmd, ...args], { cwd: root });
process.stdout.write(run.stdout);
process.stdout.write(`--- left\n${readdirSync(join(root, "d")).toSorted().join("\n")}\n`);
process.stderr.write(run.stderr);
rmSync(root, { recursive: true });
process.exit(run.exitCode);
