// Differential check of ops/nightly.sh: the committed version (shell rotation) against the working tree.
// usage: bun tmp/port-rotate/nightly.ts
import { cpSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const repo = resolve(import.meta.dir, "../..");
const run = (old: boolean) => {
  const work = mkdtempSync(join(tmpdir(), "nightly-"));
  for (const part of ["bin", "lib", "ops", "src"]) cpSync(join(repo, part), join(work, part), { recursive: true });
  if (old) {
    const committed = Bun.spawnSync(["git", "show", "HEAD:ops/nightly.sh"], { cwd: repo }).stdout;
    writeFileSync(join(work, "ops/nightly.sh"), committed);
  }
  // web, legal, edge and lab come from ops/dirs.tsv; lab is left missing
  for (const name of ["web", "legal", "edge"]) {
    mkdirSync(join(work, "root", name), { recursive: true });
    for (let day = 1; day <= 9; day++) writeFileSync(join(work, "root", name, `h-2026110${day}.tar.gz`), "");
    writeFileSync(join(work, "root", name, "h-20261101.tar.gz.hold"), "");
  }
  const p = Bun.spawnSync(["bash", join(work, "ops/nightly.sh")], {
    env: { ...process.env, BACKUP_ROOT: join(work, "root") },
  });
  const left = ["web", "legal", "edge"].map((name) => readdirSync(join(work, "root", name)).sort().join(" "));
  return JSON.stringify({ exit: p.exitCode, stdout: p.stdout.toString(), left }, null, 1);
};

const [before, after] = [run(true), run(false)];
console.log(after);
console.log(before === after ? "nightly: match" : `nightly: DIFF, shell was\n${before}`);
