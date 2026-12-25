// usage: case.ts <impl root> <case.json>
// Runs one argv in a fresh directory, then prints every file it left. Exits with the CLI's own code.
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [root, input] = process.argv.slice(2);
const argv: string[] = JSON.parse(readFileSync(input, "utf8"));
const dir = mkdtempSync(join(tmpdir(), "case-"));
mkdirSync(join(dir, "data"));
const seed = "B1\t1450\nB2\t=B1*0.3\nB1\t1500\n-\tdash\n";
writeFileSync(join(dir, "data/sheet.tsv"), seed);
writeFileSync(join(dir, "s.tsv"), "B1\tother\n");
const proc = Bun.spawnSync(["bun", resolve(root, "bin/cell.ts"), ...argv], { cwd: dir, stdout: "pipe", stderr: "pipe" });
process.stdout.write(proc.stdout);
process.stderr.write(proc.stderr);
for (const path of (readdirSync(dir, { recursive: true }) as string[]).sort()) {
  if (path !== "data") console.log(`--- ${JSON.stringify(path)} ${JSON.stringify(readFileSync(join(dir, path), "utf8"))}`);
}
rmSync(dir, { recursive: true });
process.exit(proc.exitCode);
