// bun run.ts <cell.ts> <case.json>: run one argv in a fresh directory, then dump the files it left.
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [impl, file] = process.argv.slice(2);
const argv: string[] = JSON.parse(readFileSync(file, "utf8"));
const dir = mkdtempSync(join(tmpdir(), "cell-"));
mkdirSync(join(dir, "data"));
cpSync(resolve(import.meta.dir, "seed.tsv"), join(dir, "data/sheet.tsv"));
const proc = Bun.spawnSync(["bun", resolve(impl), ...argv], { cwd: dir, stdout: "pipe", stderr: "pipe" });
process.stdout.write(proc.stdout);
process.stderr.write(proc.stderr);
for (const name of (readdirSync(dir, { recursive: true }) as string[]).sort())
  if (statSync(join(dir, name)).isFile()) console.log(`== ${name}\n${readFileSync(join(dir, name), "utf8")}`);
rmSync(dir, { recursive: true });
process.exit(proc.exitCode);
