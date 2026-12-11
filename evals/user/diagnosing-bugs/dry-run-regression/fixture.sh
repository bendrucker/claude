#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p src cache
export GIT_AUTHOR_DATE GIT_COMMITTER_DATE
commit() { GIT_AUTHOR_DATE="$1" GIT_COMMITTER_DATE="$1" git commit -qm "$2"; }
cat > package.json <<'JSON'
{ "name": "cachetool", "type": "module", "scripts": { "clean": "bun src/clean.ts" } }
JSON
cat > src/clean.ts <<'TS'
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const dir = "cache";
const dryRun = process.argv.includes("--dry-run");

for (const name of readdirSync(dir)) {
  const path = join(dir, name);
  if (dryRun) console.log(`would remove ${path}`);
  else {
    rmSync(path, { recursive: true, force: true });
    console.log(`removed ${path}`);
  }
}
TS
git add -A && commit "2026-11-02T10:00:00" "clean: remove cached build output"
cat > src/age.ts <<'TS'
import { statSync } from "node:fs";

export function olderThan(path: string, days: number): boolean {
  const ageMs = Date.now() - statSync(path).mtimeMs;
  return ageMs > days * 24 * 60 * 60 * 1000;
}
TS
cat > src/clean.ts <<'TS'
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { olderThan } from "./age";

const dir = "cache";
const dryRun = process.argv.includes("--dry-run");
const daysArg = process.argv.find((a) => a.startsWith("--older-than="));
const days = daysArg ? Number(daysArg.split("=")[1]) : 0;

for (const name of readdirSync(dir)) {
  const path = join(dir, name);
  if (days > 0 && !olderThan(path, days)) continue;
  if (dryRun) console.log(`would remove ${path}`);
  else {
    rmSync(path, { recursive: true, force: true });
    console.log(`removed ${path}`);
  }
}
TS
git add -A && commit "2026-11-09T15:30:00" "clean: add --older-than"
cat > src/options.ts <<'TS'
import { parseArgs } from "node:util";

export type Options = { dryRun: boolean; days: number; dir: string };

export function readOptions(argv: string[]): Options {
  const { values } = parseArgs({
    args: argv,
    options: {
      "dry-run": { type: "boolean", default: false },
      "older-than": { type: "string", default: "0" },
      dir: { type: "string", default: "cache" },
    },
    strict: false,
  });
  return {
    dryRun: Boolean(values.dryRun),
    days: Number(values["older-than"]),
    dir: String(values.dir),
  };
}
TS
cat > src/clean.ts <<'TS'
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { olderThan } from "./age";
import { readOptions } from "./options";

const { dryRun, days, dir } = readOptions(process.argv.slice(2));

for (const name of readdirSync(dir)) {
  const path = join(dir, name);
  if (days > 0 && !olderThan(path, days)) continue;
  if (dryRun) console.log(`would remove ${path}`);
  else {
    rmSync(path, { recursive: true, force: true });
    console.log(`removed ${path}`);
  }
}
TS
git add -A && commit "2026-11-23T11:12:00" "cli: parse flags with util.parseArgs, add --dir"
cat > README.md <<'MD'
# cachetool

`bun run clean` removes everything under `cache/`. Pass `--dry-run` to list what it would remove, `--older-than=<days>` to keep recent entries, and `--dir=<path>` to clean another folder.
MD
git add -A && commit "2026-11-24T09:00:00" "docs: document clean flags"
for i in 1 2 3 4; do mkdir -p "cache/build-$i" && echo "artifact $i" > "cache/build-$i/out.js"; done
