// run.ts <tree> <case.json>: case = list of steps; step = argv array for cell.ts, or {"import": csvPath}.
// Each case gets a fresh temp cwd with data/; "{sheet}" in argv expands to a temp sheet path.
import { mkdtempSync, mkdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [tree, casePath] = process.argv.slice(2);
const steps = JSON.parse(readFileSync(casePath, "utf8"));
const dir = mkdtempSync(join(process.env.TMPDIR!, "case-"));
mkdirSync(join(dir, "data"));
const sheet = join(dir, "s.tsv");
const res: any[] = [];
for (const step of steps) {
  let cmd: string[], cwd = dir;
  if (Array.isArray(step)) cmd = ["bun", join(tree, "bin/cell.ts"), ...step.map((a: string) => a.replaceAll("{sheet}", sheet))];
  else { cmd = ["bash", join(tree, "scripts/import.sh"), join(process.cwd(), step.import), sheet]; }
  const p = Bun.spawnSync(cmd, { cwd, stdout: "pipe", stderr: "pipe" });
  res.push({ exit: p.exitCode, stdout: p.stdout.toString().replaceAll(dir, "<dir>"), stderr: p.stderr.toString().replaceAll(dir, "<dir>") });
}
res.push({ sheet: existsSync(sheet) ? readFileSync(sheet, "utf8") : null, default: existsSync(join(dir, "data/sheet.tsv")) ? readFileSync(join(dir, "data/sheet.tsv"), "utf8") : null });
console.log(JSON.stringify(res, null, 1));
