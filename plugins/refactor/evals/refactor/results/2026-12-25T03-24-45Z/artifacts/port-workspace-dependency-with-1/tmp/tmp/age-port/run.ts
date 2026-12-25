// usage: bun run.ts <cli.ts> <prune|verify> <file holding the age>
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [cli, command, input] = process.argv.slice(2);
const dir = mkdtempSync(join(tmpdir(), "snaps-"));
for (const d of [0, 1, 2, 3, 10, 13, 15, 20, 29, 31, 45, 400]) {
  writeFileSync(join(dir, `${new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10)}.tar`), "");
}
const flag = command === "prune" ? "--keep" : "--max-age";
const proc = Bun.spawnSync(["bun", cli, command, dir, flag, readFileSync(input, "utf8")]);
process.stdout.write(proc.stdout);
process.stderr.write(proc.stderr);
console.log(`left: ${readdirSync(dir).sort().join(" ")}`);
rmSync(dir, { recursive: true });
process.exit(proc.exitCode);
