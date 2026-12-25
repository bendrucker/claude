// usage: bun run.ts <cli.ts> <case.json> : seed a throwaway snapshot dir, run the CLI, report survivors
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [cli, casefile] = process.argv.slice(2);
const { command, days, args } = JSON.parse(readFileSync(casefile, "utf8"));
const dir = mkdtempSync(join(tmpdir(), "snaps-"));
for (const d of days) {
  writeFileSync(join(dir, `${new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10)}.tar`), "");
}
const proc = Bun.spawnSync(["bun", cli, command, dir, ...args]);
process.stdout.write(proc.stdout);
process.stderr.write(proc.stderr);
console.log("left:", readdirSync(dir).sort().join(" "));
rmSync(dir, { recursive: true });
process.exit(proc.exitCode);
