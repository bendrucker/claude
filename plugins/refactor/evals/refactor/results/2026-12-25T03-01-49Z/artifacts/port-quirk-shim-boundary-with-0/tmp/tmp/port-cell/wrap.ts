// usage: wrap.ts <cell.ts> <case.json>
// Runs one case in a fresh directory, then prints every file it left. Exits with the command's own code.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [impl, input] = process.argv.slice(2);
const { argv, seed } = JSON.parse(readFileSync(input, "utf8"));
const dir = mkdtempSync(join(tmpdir(), "cell-"));
mkdirSync(join(dir, "data"));
if (seed !== null) writeFileSync(join(dir, "data/sheet.tsv"), seed);
const proc = Bun.spawnSync(["bun", resolve(impl), ...argv], { cwd: dir, stdout: "pipe", stderr: "pipe" });
process.stdout.write(proc.stdout);
process.stderr.write(proc.stderr);
for (const name of (readdirSync(dir, { recursive: true }) as string[]).sort()) {
  if (statSync(join(dir, name)).isFile()) console.log(`--- ${name}: ${JSON.stringify(readFileSync(join(dir, name), "utf8"))}`);
}
rmSync(dir, { recursive: true });
process.exit(proc.exitCode);
