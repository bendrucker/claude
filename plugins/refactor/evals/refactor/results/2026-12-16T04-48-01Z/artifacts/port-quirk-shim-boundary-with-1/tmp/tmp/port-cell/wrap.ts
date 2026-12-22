// usage: bun wrap.ts <cell.ts> <input.json>
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
const [script, input] = process.argv.slice(2);
const argv: string[] = JSON.parse(readFileSync(input, "utf8"));
const dir = mkdtempSync(join(process.env.TMPDIR!, "run-"));
mkdirSync(join(dir, "data"));
writeFileSync(join(dir, "data/sheet.tsv"), "A1\tRent\nB1\t1450\n");
const p = Bun.spawnSync(["bun", script, ...argv], { cwd: dir, stdout: "pipe", stderr: "pipe" });
process.stdout.write(p.stdout.toString());
process.stderr.write(p.stderr.toString());
for (const d of ["data", "."]) for (const f of readdirSync(join(dir, d))) {
  const path = join(dir, d, f);
  if (f.endsWith(".tsv") && existsSync(path)) process.stdout.write(`--- ${d}/${f}\n${readFileSync(path, "utf8")}`);
}
process.exit(p.exitCode ?? 99);
