// usage: one.ts <cell.ts> <argv.json> : run in a fresh directory, print output and resulting files.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const [impl, input] = process.argv.slice(2);
const dir = mkdtempSync(join(tmpdir(), "cell-"));
mkdirSync(join(dir, "data"));
writeFileSync(join(dir, "data/sheet.tsv"), "B1\t1450\nB2\t=B1*0.3\n");
const p = Bun.spawnSync(["bun", resolve(impl), ...JSON.parse(readFileSync(input, "utf8"))], { cwd: dir });
process.stdout.write(p.stdout);
process.stderr.write(p.stderr);
for (const f of (readdirSync(dir, { recursive: true }) as string[]).sort())
  if (statSync(join(dir, f)).isFile()) console.log(`--- ${f}: ${JSON.stringify(readFileSync(join(dir, f), "utf8"))}`);
rmSync(dir, { recursive: true });
process.exit(p.exitCode);
