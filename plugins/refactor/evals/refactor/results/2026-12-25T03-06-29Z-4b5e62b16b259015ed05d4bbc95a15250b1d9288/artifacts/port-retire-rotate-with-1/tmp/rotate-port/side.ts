// usage: bun side.ts <old|new> <case.json>  — runs one implementation on a fresh copy of the case's directory.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [side, path] = process.argv.slice(2);
const repo = resolve(import.meta.dir, "../..");
const { args, files } = JSON.parse(readFileSync(path, "utf8")) as { args: string[]; files: string[] };
const root = mkdtempSync(join(tmpdir(), "side-"));
const dir = join(root, "backups");
mkdirSync(dir);
for (const file of files) writeFileSync(join(dir, file), "");
const impl = side === "old" ? [join(repo, "bin/rotate.sh")] : ["bun", join(repo, "src/rotate.ts")];
const run = Bun.spawnSync([...impl, ...args.map((a) => a.replace("{dir}", dir))], { cwd: root });
const clean = (b: Buffer) => b.toString().replaceAll(root, "<root>");
process.stdout.write(`${clean(run.stdout)}--- left\n${readdirSync(dir).toSorted().join("\n")}\n`);
process.stderr.write(clean(run.stderr));
rmSync(root, { recursive: true });
process.exit(run.exitCode);
