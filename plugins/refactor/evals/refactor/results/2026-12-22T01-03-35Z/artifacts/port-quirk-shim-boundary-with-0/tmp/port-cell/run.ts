// usage: run.ts <old|new> <case.json>. Runs one invocation in a fresh temp dir; prints every observable.
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [side, caseFile] = process.argv.slice(2);
const root = resolve(import.meta.dir, "../..");
const script = side === "old" ? join(import.meta.dir, "old/bin/cell.ts") : join(root, "bin/cell.ts");
const dir = mkdtempSync(join(tmpdir(), "cell-"));
mkdirSync(join(dir, "data"));
writeFileSync(join(dir, "data/sheet.tsv"), "B1\t5\nB2\t=B1*2\n");
const argv: string[] = JSON.parse(readFileSync(caseFile, "utf8"));
const proc = Bun.spawnSync(["bun", script, ...argv], { cwd: dir, stdout: "pipe", stderr: "pipe" });
process.stdout.write(proc.stdout);
process.stderr.write(proc.stderr);
for (const name of (readdirSync(dir, { recursive: true }) as string[]).sort()) {
  try { console.log(`--- ${name}: ${JSON.stringify(readFileSync(join(dir, name), "utf8"))}`); } catch {}
}
rmSync(dir, { recursive: true });
process.exit(proc.exitCode);
