// usage: run.ts <cli.ts> <case.json>. Runs one case in a fresh directory; prints the CLI's output and
// every file left behind, and exits with the CLI's own exit code.
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [cli, input] = process.argv.slice(2);
const { argv, seed } = JSON.parse(readFileSync(input, "utf8"));
const dir = mkdtempSync(join(tmpdir(), "cell-"));
mkdirSync(join(dir, "data"));
if (seed !== null) for (const name of ["data/sheet.tsv", "s.tsv"]) writeFileSync(join(dir, name), seed);
const proc = Bun.spawnSync([process.execPath, resolve(cli), ...argv], { cwd: dir, stdout: "pipe", stderr: "pipe" });
process.stdout.write(proc.stdout);
process.stderr.write(proc.stderr);
for (const name of (readdirSync(dir, { recursive: true }) as string[]).sort()) {
  const path = join(dir, name);
  if (statSync(path).isFile()) console.log(`--- ${name} ${JSON.stringify(readFileSync(path, "utf8"))}`);
}
rmSync(dir, { recursive: true });
process.exit(proc.exitCode);
