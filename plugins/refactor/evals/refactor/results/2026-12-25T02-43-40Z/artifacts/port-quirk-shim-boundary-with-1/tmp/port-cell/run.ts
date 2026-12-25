// Runs one CLI on one case (a JSON argv) in a fresh directory, then prints the sheets it left.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [cli, input] = process.argv.slice(2);
const dir = mkdtempSync(join(tmpdir(), "cell-"));
mkdirSync(join(dir, "data"));
const seed = "B1\t100\nB2\t=B1*0.3\n";
for (const f of ["data/sheet.tsv", "s.tsv"]) writeFileSync(join(dir, f), seed);
const proc = Bun.spawnSync(["bun", resolve(cli), ...JSON.parse(readFileSync(input, "utf8"))], { cwd: dir });
process.stdout.write(proc.stdout);
process.stderr.write(proc.stderr);
for (const f of ["data/sheet.tsv", "s.tsv", "=s.tsv"])
  if (existsSync(join(dir, f))) process.stdout.write(`--- ${f}\n${readFileSync(join(dir, f), "utf8")}`);
rmSync(dir, { recursive: true });
process.exit(proc.exitCode);
