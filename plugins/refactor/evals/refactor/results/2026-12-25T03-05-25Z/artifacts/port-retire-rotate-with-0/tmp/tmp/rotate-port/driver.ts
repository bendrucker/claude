// usage: bun tmp/rotate-port/driver.ts old|new <case.json>
// Builds a fresh fixture, runs one implementation on it, prints its output and what is left.
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const [side, file] = process.argv.slice(2);
const spec: { args?: string[]; files?: string[]; nightly?: boolean } = await Bun.file(file).json();
const repo = resolve(import.meta.dir, "../..");
const work = mkdtempSync(join(tmpdir(), "diff-"));
const data = join(work, "data");
mkdirSync(data);
for (const f of spec.files ?? []) {
  const path = join(data, f);
  if (f.endsWith("/")) mkdirSync(path, { recursive: true });
  else {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "");
  }
}

let cmd: string[];
let cwd = repo;
if (spec.nightly) {
  cwd = join(work, "repo");
  for (const p of ["bin", "lib", "src", "ops"]) cpSync(join(repo, p), join(cwd, p), { recursive: true });
  if (side === "old") {
    const original = Bun.spawnSync(["git", "show", "42df601:ops/nightly.sh"], { cwd: repo });
    writeFileSync(join(cwd, "ops/nightly.sh"), original.stdout);
  }
  cmd = ["bash", "ops/nightly.sh"];
} else {
  const args = spec.args!.map((a) => a.replace("@DIR", data));
  cmd = side === "old" ? ["bash", "bin/rotate.sh", ...args] : ["bun", "src/rotate.ts", ...args];
}

const run = Bun.spawnSync(cmd, { cwd, env: { ...process.env, BACKUP_ROOT: data } });
process.stdout.write(run.stdout.toString());
process.stderr.write(run.stderr.toString().replaceAll(work, "<work>"));
console.log("--- left:\n" + readdirSync(data, { recursive: true }).map(String).sort().join("\n"));
rmSync(work, { recursive: true, force: true });
process.exit(run.exitCode);
