import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [side, casePath] = process.argv.slice(2);
const repo = resolve(import.meta.dir, "../..");
const root = side === "old" ? join(import.meta.dir, "old") : repo;
const { argv, seed, importCsv } = JSON.parse(readFileSync(casePath, "utf8"));

const dir = mkdtempSync(join(process.env.TMPDIR!, "cell-"));
for (const part of ["bin", "lib", "scripts"]) cpSync(join(root, part), join(dir, part), { recursive: true });
mkdirSync(join(dir, "data"));
writeFileSync(join(dir, "data/sheet.tsv"), seed ?? "");
if (importCsv !== undefined) writeFileSync(join(dir, "in.csv"), importCsv);

const command = importCsv !== undefined ? ["bash", "scripts/import.sh", "in.csv", ...argv] : ["bun", "bin/cell.ts", ...argv];
const proc = Bun.spawnSync(command, { cwd: dir, stdout: "pipe", stderr: "pipe" });
process.stdout.write(proc.stdout.toString());
process.stderr.write(proc.stderr.toString());
// Every file left behind, so writes are compared as well as output.
for (const name of (readdirSync(dir, { recursive: true }) as string[]).sort()) {
  if (/^(bin|lib|scripts)(\/|$)/.test(name) || !statSync(join(dir, name)).isFile()) continue;
  process.stdout.write(`\n--- ${name}\n${JSON.stringify(readFileSync(join(dir, name), "utf8"))}`);
}
rmSync(dir, { recursive: true });
process.exit(proc.exitCode);
