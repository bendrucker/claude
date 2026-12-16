#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p src "Client Docs" notes backups
echo "contract" > "Client Docs/contract.txt"
echo "todo" > notes/todo.txt
cat > package.json <<'JSON'
{
  "name": "vault",
  "type": "module",
  "scripts": {
    "backup": "bun src/cli.ts backup",
    "restore": "bun src/cli.ts restore",
    "prune": "bun src/cli.ts prune"
  }
}
JSON
cat > src/shell.ts <<'TS'
export function sh(command: string): void {
  const proc = Bun.spawnSync(["sh", "-c", command], { stderr: "inherit", stdout: "inherit" });
  if (proc.exitCode !== 0) throw new Error(`command failed (${proc.exitCode}): ${command}`);
}
TS
cat > src/backup.ts <<'TS'
import { sh } from "./shell";

export function backup(folder: string): string {
  const dest = `backups/${folder.replaceAll("/", "_")}-${Date.now()}`;
  sh(`cp -R ${folder} ${dest}`);
  return dest;
}
TS
cat > src/restore.ts <<'TS'
import { sh } from "./shell";

export function restore(snapshot: string, folder: string): void {
  sh(`rm -rf ${folder} && cp -R backups/${snapshot} ${folder}`);
}
TS
cat > src/prune.ts <<'TS'
import { readdirSync } from "node:fs";
import { sh } from "./shell";

export function prune(keep: number): string[] {
  const snapshots = readdirSync("backups").sort();
  const doomed = snapshots.slice(0, Math.max(0, snapshots.length - keep));
  for (const name of doomed) sh(`rm -rf backups/${name}`);
  return doomed;
}
TS
cat > src/cli.ts <<'TS'
import { backup } from "./backup";
import { restore } from "./restore";
import { prune } from "./prune";

const [command, a = "", b = ""] = process.argv.slice(2);
if (command === "backup") console.log(`backup written to ${backup(a)}`);
else if (command === "restore") restore(a, b);
else if (command === "prune") console.log(`pruned ${prune(Number(a || 5)).length}`);
TS
touch backups/.keep
git add -A && git commit -qm "vault: backup, restore, prune"
