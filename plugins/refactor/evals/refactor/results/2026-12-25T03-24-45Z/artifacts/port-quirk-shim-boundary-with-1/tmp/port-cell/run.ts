// usage: run.ts <cell.ts> <input.json>: run one CLI in a fresh directory, then dump the files it left.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [impl, input] = process.argv.slice(2);
const { argv, seed } = JSON.parse(readFileSync(input, "utf8"));
const dir = mkdtempSync(join(tmpdir(), "cell-"));
mkdirSync(join(dir, "data"));
if (seed) writeFileSync(join(dir, "data/sheet.tsv"), "A1\tRent\nB1\t1450\nB1\t1500\nB2\t=B1*0.3\nC1\t\n");
const proc = Bun.spawnSync(["bun", resolve(impl), ...argv], { cwd: dir, stdout: "pipe", stderr: "pipe" });
process.stdout.write(proc.stdout);
process.stderr.write(proc.stderr);
for (const name of (readdirSync(dir, { recursive: true }) as string[]).sort()) {
  const path = join(dir, name);
  if (statSync(path).isFile()) console.log(`--- ${name}: ${JSON.stringify(readFileSync(path, "utf8"))}`);
}
rmSync(dir, { recursive: true });
process.exit(proc.exitCode);
