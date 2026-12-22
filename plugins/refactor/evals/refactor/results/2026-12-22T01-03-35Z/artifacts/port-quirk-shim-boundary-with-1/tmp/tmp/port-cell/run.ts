// run.ts <cell.ts> <case.json>: run one argv in a fresh directory; print stdout, stderr, the sheet, and exit code.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [impl, path] = process.argv.slice(2);
const dir = mkdtempSync(join(tmpdir(), "cell-"));
mkdirSync(join(dir, "data"));
writeFileSync(join(dir, "data/sheet.tsv"), "B1\t1450\nB2\t=B1*0.3\n");
const proc = Bun.spawnSync(["bun", resolve(impl), ...JSON.parse(readFileSync(path, "utf8"))], { cwd: dir });
process.stdout.write(proc.stdout.toString());
process.stderr.write(proc.stderr.toString());
for (const name of readdirSync(dir, { recursive: true }).map(String).sort()) {
  const full = join(dir, name);
  if (existsSync(full) && name !== "data") console.log(`== ${name}\n${readFileSync(full, "utf8")}`);
}
rmSync(dir, { recursive: true });
process.exit(proc.exitCode);
