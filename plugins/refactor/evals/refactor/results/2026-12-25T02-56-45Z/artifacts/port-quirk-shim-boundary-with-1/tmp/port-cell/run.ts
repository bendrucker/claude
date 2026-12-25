// Run one case against one implementation in a fresh directory; print its output and the files it left.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const [impl, input] = process.argv.slice(2);
const { argv, sheet } = JSON.parse(readFileSync(input, "utf8"));
const dir = mkdtempSync(join(process.env.TMPDIR!, "case-"));
mkdirSync(join(dir, "data"));
if (sheet !== null) writeFileSync(join(dir, "data/sheet.tsv"), sheet);
const p = Bun.spawnSync(["bun", resolve(impl, "bin/cell.ts"), ...argv], { cwd: dir });
process.stdout.write(p.stdout);
process.stderr.write(p.stderr);
for (const f of readdirSync(dir, { recursive: true }).map(String).sort())
  if (statSync(join(dir, f)).isFile()) console.log(`FILE ${JSON.stringify(f)} ${JSON.stringify(readFileSync(join(dir, f), "utf8"))}`);
rmSync(dir, { recursive: true });
process.exit(p.exitCode);
