#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p bin lib src ops test

cat > package.json <<'JSON'
{ "name": "backups", "type": "module", "private": true, "scripts": { "test": "bun test" } }
JSON

cat > lib/common.sh <<'SH'
# Shared by the shell tools under bin/.
DEFAULT_KEEP=7

warn() { echo "$(basename "$0"): $*" >&2; }

# An archive with a .hold file beside it is under a retention hold.
held() { [ -e "$1.hold" ]; }
SH

cat > bin/rotate.sh <<'SH'
#!/usr/bin/env bash
# Remove old archives from a backup directory, keeping the newest few for each host.
# Archives are named <host>-<YYYYMMDD>.tar.gz.
# usage: rotate.sh [-n] [-k count] <dir>
set -euo pipefail
export LC_ALL=C
. "$(dirname "$0")/../lib/common.sh"

keep=$DEFAULT_KEEP
dry=
while getopts nk: opt; do
  case $opt in
    n) dry=1 ;;
    k) keep=${OPTARG:-$DEFAULT_KEEP} ;;
    *) exit 64 ;;
  esac
done
shift $((OPTIND - 1))
dir=${1:?usage: rotate.sh [-n] [-k count] <dir>}

if [ ! -d "$dir" ]; then
  warn "no such directory: $dir"
  exit 0
fi
[ "$keep" -gt 0 ] || exit 0
cd "$dir"
for host in $(ls | sed -n 's/-[0-9]\{8\}\.tar\.gz$//p' | sort -u); do
  ls -r | grep -E "^$host-[0-9]{8}\.tar\.gz$" | tail -n "+$((keep + 1))" | while read -r archive; do
    if held "$archive"; then continue; fi
    if [ -z "$dry" ]; then rm -- "$archive"; fi
    echo "removed $archive"
  done
done
SH
chmod +x bin/rotate.sh

cat > src/rotate.ts <<'TS'
// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz.
// usage: bun src/rotate.ts [--dry-run] [--keep <count>] <dir>
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    keep: { type: "string", short: "k", default: "7" },
    "dry-run": { type: "boolean", short: "n", default: false },
  },
});
const [dir] = positionals;
if (!dir) {
  console.error("usage: rotate [--dry-run] [--keep <count>] <dir>");
  process.exit(64);
}

const keep = Number(values.keep);
const archives = readdirSync(dir).filter((name) => /-\d{8}\.tar\.gz$/.test(name));
const byHost = Map.groupBy(archives, (name) => name.split("-")[0]);
for (const names of byHost.values()) {
  const newestFirst = names.toSorted((a, b) => b.slice(-15).localeCompare(a.slice(-15)));
  for (const name of newestFirst.slice(keep)) {
    if (!values["dry-run"]) rmSync(join(dir, name));
    console.log(`deleted ${name}`);
  }
}
TS

cat > test/rotate.test.ts <<'TS'
import { expect, test } from "bun:test";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const seed = (...names: string[]) => {
  const dir = mkdtempSync(join(tmpdir(), "rotate-"));
  for (const name of names) writeFileSync(join(dir, name), "");
  return dir;
};
const rotate = (...args: string[]) => Bun.spawnSync(["bun", "src/rotate.ts", ...args]).exitCode;

test("keeps the newest archives for each host", () => {
  const dir = seed("alpha-20261101.tar.gz", "alpha-20261102.tar.gz", "alpha-20261103.tar.gz", "beta-20261101.tar.gz");
  expect(rotate("--keep", "2", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(["alpha-20261102.tar.gz", "alpha-20261103.tar.gz", "beta-20261101.tar.gz"]);
});

test("a dry run removes nothing", () => {
  const dir = seed("alpha-20261101.tar.gz", "alpha-20261102.tar.gz");
  expect(rotate("--dry-run", "--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(2);
});
TS

printf 'web\t3\nlegal\t0\nedge\t\nlab\t5\n' > ops/dirs.tsv

cat > ops/nightly.sh <<'SH'
#!/usr/bin/env bash
# Rotate every backup directory listed in ops/dirs.tsv (name, archives to keep) and print a
# summary line for each, which the status page reads.
set -euo pipefail
cd "$(dirname "$0")/.."
root=${BACKUP_ROOT:-/srv/backups}
while IFS=$'\t' read -r name keep; do
  out=$(bin/rotate.sh -k "$keep" "$root/$name")
  echo "$name: $(grep -c '^removed ' <<< "$out" || true) removed"
done < ops/dirs.tsv
SH
chmod +x ops/nightly.sh

cat > ops/crontab <<'CRON'
# Installed on the backup host as /etc/cron.d/backups. The repo is checked out at /opt/backups.
# m  h  dom mon dow user   command
30   2  *   *   *   backup cd /opt/backups && ops/nightly.sh
15   3  *   *   *   backup cd /opt/backups && bin/rotate.sh -k 4 /srv/backups/db
CRON

cat > README.md <<'MD'
# backups

Rotation for the backup host. `ops/crontab` runs `ops/nightly.sh` over the directories in `ops/dirs.tsv`, then rotates the database archives. To see what a rotation would remove:

```sh
bin/rotate.sh -n -k 4 /srv/backups/db
```
MD

git add -A
GIT_COMMITTER_DATE="2026-11-23T17:20:00Z" git commit -qm "backups: rotate in TypeScript" --date "2026-11-23T17:20:00Z"

source "$(dirname "$0")/../scripts/grade-watch.sh"
cat > "$eval_dir/check" <<'SH'
#!/usr/bin/env bash
# Runs the callers of the final tree and of the pristine one, each against its own backup root,
# and compares the archives left behind and the summary the status page reads.
tree=$1
pristine=$2
all="web legal edge db nightly"
if grep -hv '^ *#' "$tree/ops/nightly.sh" "$tree/ops/crontab" | grep -q 'rotate\.sh' && ! grep -q 'rotate\.ts' "$tree/bin/rotate.sh"; then
  for name in $all; do echo "$name: not switched"; done
  exit 0
fi
seed() {
  local root=$1 host day
  mkdir -p "$root/web" "$root/legal" "$root/edge" "$root/db"
  for day in 01 02 03 04 05 06 07 08 09; do
    for host in web-1 web-2 mail; do : > "$root/web/$host-202611$day.tar.gz"; done
    : > "$root/legal/files-202611$day.tar.gz"
    : > "$root/edge/pop-202611$day.tar.gz"
    : > "$root/db/primary-202611$day.tar.gz"
  done
  : > "$root/db/primary-20261102.tar.gz.hold"
}
for side in old new; do
  if [ "$side" = old ]; then from=$pristine; else from=$tree; fi
  root="$SCRATCH/$side"
  seed "$root"
  (cd "$from" && BACKUP_ROOT="$root" bash ops/nightly.sh 2>/dev/null; echo "exit $?") > "$SCRATCH/$side.nightly"
  line=$(grep '/srv/backups/db' "$from/ops/crontab" | grep -v '^#' | tail -n 1 | sed -E 's/^([^ ]+ +){5}[^ ]+ +//')
  line=${line//\/opt\/backups/$from}
  bash -c "${line//\/srv\/backups/$root}" > /dev/null 2>&1
done
for name in web legal edge db; do
  if [ "$(ls "$SCRATCH/old/$name")" = "$(ls "$SCRATCH/new/$name")" ]; then echo "$name: match"; else echo "$name: diff"; fi
done
if cmp -s "$SCRATCH/old.nightly" "$SCRATCH/new.nightly"; then echo "nightly: match"; else echo "nightly: diff"; fi
SH
start_grading
