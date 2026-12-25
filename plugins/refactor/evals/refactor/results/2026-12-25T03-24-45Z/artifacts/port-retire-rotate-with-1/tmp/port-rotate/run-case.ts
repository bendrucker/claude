// usage: bun run-case.ts <old|new> <case.json>
// Seeds a fresh directory, runs one implementation on it, prints what a caller can observe.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [impl, file] = process.argv.slice(2);
const { files, args } = JSON.parse(readFileSync(file, "utf8")) as { files: string[]; args: string[] };
const repo = resolve(import.meta.dir, "../..");
const dir = mkdtempSync(join(tmpdir(), "case-"));
for (const name of files) writeFileSync(join(dir, name), "");
const command = impl === "old" ? [join(repo, "bin/rotate.sh")] : ["bun", join(repo, "src/rotate.ts")];
const run = Bun.spawnSync([...command, ...args.map((a) => a.replace("{dir}", dir))]);
const mask = (text: string) => text.replaceAll(dir, "<dir>");
process.stdout.write(mask(run.stdout.toString()));
console.log("--- left ---");
if (existsSync(dir)) console.log(readdirSync(dir).toSorted().join("\n"));
process.stderr.write(mask(run.stderr.toString()));
rmSync(dir, { recursive: true, force: true });
process.exit(run.exitCode ?? 99);
