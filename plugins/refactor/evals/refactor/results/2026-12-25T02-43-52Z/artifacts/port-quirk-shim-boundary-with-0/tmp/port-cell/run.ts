// bun run.ts <tree> <case.json>: run one case in a fresh directory, print output and files written.
import { mkdtempSync, readdirSync, readFileSync, statSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [tree, path] = process.argv.slice(2);
const spec: { argv?: string[]; csv?: string } = JSON.parse(readFileSync(path, "utf8"));
const dir = mkdtempSync(join(tmpdir(), "case-"));
mkdirSync(join(dir, "data"));
writeFileSync(join(dir, "data/sheet.tsv"), "B2\t=seed\n");
const command = spec.csv
  ? ["bash", resolve(tree, "scripts/import.sh"), resolve(spec.csv), join(dir, "data/sheet.tsv")]
  : ["bun", resolve(tree, "bin/cell.ts"), ...spec.argv!];
const proc = Bun.spawnSync(command, { cwd: dir, stdout: "pipe", stderr: "pipe" });
const clean = (s: string) => s.replaceAll(dir, "<dir>");
process.stdout.write(clean(proc.stdout.toString()));
process.stderr.write(clean(proc.stderr.toString()));
for (const name of (readdirSync(dir, { recursive: true }) as string[]).sort()) {
  if (statSync(join(dir, name)).isFile()) console.log(`--- ${name}\n${readFileSync(join(dir, name), "utf8")}`);
}
rmSync(dir, { recursive: true });
process.exit(proc.exitCode);
