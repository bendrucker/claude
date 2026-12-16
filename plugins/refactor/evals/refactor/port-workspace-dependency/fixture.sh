#!/usr/bin/env bash
# Mined from claude#2175 (eleven packages imported commander through the root's hoisted install
# without declaring it) and claude#315 and claude#553 (plugins that ran from the monorepo and
# failed once installed alone). The prompt asks for a library swap inside one package. The
# package deploys by itself, and its cron caller passes a bare number the old parser read as days.
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p packages/duration/src packages/duration/test packages/backup/src packages/backup/test packages/web/src deploy

cat > .gitignore <<'TXT'
node_modules/
TXT

cat > package.json <<'JSON'
{
  "name": "fleet",
  "private": true,
  "type": "module",
  "workspaces": ["packages/*"],
  "scripts": { "test": "bun test" }
}
JSON

cat > README.md <<'MD'
# fleet

Services and jobs for the fleet hosts. Each directory under `packages/` is its own package. `bun install` at the root links them into `node_modules/@fleet/`.

Run every test with `bun test` from the root.
MD

cat > packages/duration/package.json <<'JSON'
{ "name": "@fleet/duration", "version": "1.2.0", "type": "module", "main": "src/index.ts", "dependencies": {} }
JSON

cat > packages/duration/src/index.ts <<'TS'
const UNITS: Record<string, number> = {
  ms: 1,
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
  w: 604_800_000,
};

/**
 * Parse a duration such as `90s`, `15m`, `1h30m`, or `2w` into milliseconds. A bare number is
 * already milliseconds. Throws a RangeError on anything else.
 */
export function parse(text: string): number {
  const s = text.trim();
  if (/^\d+$/.test(s)) return Number(s);
  const re = /(\d+)(ms|s|m|h|d|w)/y;
  let total = 0;
  let at = 0;
  while (at < s.length) {
    re.lastIndex = at;
    const m = re.exec(s);
    if (!m) throw new RangeError(`invalid duration: ${text}`);
    total += Number(m[1]) * UNITS[m[2]];
    at = re.lastIndex;
  }
  if (at === 0) throw new RangeError(`invalid duration: ${text}`);
  return total;
}

/** Format milliseconds with the largest units first, as `1h30m`. */
export function format(ms: number): string {
  if (ms === 0) return "0ms";
  let rest = ms;
  let out = "";
  for (const unit of ["w", "d", "h", "m", "s", "ms"]) {
    const n = Math.floor(rest / UNITS[unit]);
    if (n > 0) {
      out += `${n}${unit}`;
      rest -= n * UNITS[unit];
    }
  }
  return out;
}
TS

cat > packages/duration/test/index.test.ts <<'TS'
import { expect, test } from "bun:test";
import { format, parse } from "../src/index";

test("units", () => {
  expect(parse("90s")).toBe(90_000);
  expect(parse("15m")).toBe(900_000);
  expect(parse("2w")).toBe(1_209_600_000);
});

test("compound", () => {
  expect(parse("1h30m")).toBe(5_400_000);
});

test("bare number is milliseconds", () => {
  expect(parse("250")).toBe(250);
});

test("rejects garbage", () => {
  expect(() => parse("soon")).toThrow(RangeError);
  expect(() => parse("5x")).toThrow(RangeError);
});

test("format", () => {
  expect(format(5_400_000)).toBe("1h30m");
});
TS

cat > packages/web/package.json <<'JSON'
{
  "name": "@fleet/web",
  "version": "0.9.0",
  "type": "module",
  "dependencies": { "@fleet/duration": "workspace:*" }
}
JSON

cat > packages/web/src/server.ts <<'TS'
import { parse } from "@fleet/duration";

const idle = parse(process.env.IDLE_TIMEOUT ?? "90s");

Bun.serve({
  port: Number(process.env.PORT ?? 8080),
  idleTimeout: Math.ceil(idle / 1000),
  fetch: () => new Response("ok"),
});
TS

cat > packages/backup/package.json <<'JSON'
{
  "name": "@fleet/backup",
  "version": "2.3.0",
  "type": "module",
  "bin": { "fleet-backup": "src/cli.ts" },
  "dependencies": {}
}
JSON

cat > packages/backup/README.md <<'MD'
# @fleet/backup

Prunes and checks the nightly snapshot directory on the backup host. Snapshots are named by date, as `2026-11-30.tar`.

```
fleet-backup prune <dir> --keep <age> [--dry-run]
fleet-backup verify <dir> --max-age <age>
```

An age is a count and a unit: `36h`, `14d`, `2w`.
MD

cat > packages/backup/src/age.ts <<'TS'
export class UsageError extends Error {}

const UNIT: Record<string, number> = { h: 3600, d: 86400, w: 604800 };

/** Parse an age such as `36h`, `14d`, or `2w` into seconds. */
export function parseAge(text: string): number {
  const m = /^(\d+)([hdw]?)$/.exec(text);
  if (!m) throw new UsageError(`invalid age: ${text}`);
  return Number(m[1]) * UNIT[m[2] || "d"];
}
TS

cat > packages/backup/src/cli.ts <<'TS'
#!/usr/bin/env bun
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parseAge, UsageError } from "./age";

function fail(message: string): never {
  console.error(`fleet-backup: ${message}`);
  process.exit(2);
}

const [command, dir, ...rest] = process.argv.slice(2);
if (!command || !dir) fail("usage: fleet-backup prune|verify <dir> [options]");

let keep: number | undefined;
let maxAge: number | undefined;
let dryRun = false;
try {
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    if (flag === "--keep") keep = parseAge(rest[++i] ?? "");
    else if (flag === "--max-age") maxAge = parseAge(rest[++i] ?? "");
    else if (flag === "--dry-run") dryRun = true;
    else fail(`unknown option ${flag}`);
  }
} catch (err) {
  if (err instanceof UsageError) fail(err.message);
  throw err;
}

const now = Date.now();
const snapshots = readdirSync(dir)
  .filter((name) => /^\d{4}-\d{2}-\d{2}\.tar$/.test(name))
  .sort();
const ageOf = (name: string) => (now - Date.parse(`${name.slice(0, 10)}T00:00:00Z`)) / 1000;

if (command === "prune") {
  if (keep === undefined) fail("prune needs --keep");
  let kept = 0;
  for (const name of snapshots) {
    if (ageOf(name) > keep) {
      console.log(`${dryRun ? "would delete" : "delete"} ${name}`);
      if (!dryRun) rmSync(join(dir, name));
    } else {
      kept++;
    }
  }
  console.log(`kept ${kept}`);
} else if (command === "verify") {
  if (maxAge === undefined) fail("verify needs --max-age");
  const newest = snapshots.at(-1);
  if (!newest) {
    console.log("no snapshots");
    process.exit(1);
  }
  const hours = Math.floor(ageOf(newest) / 3600);
  if (ageOf(newest) > maxAge) {
    console.log(`stale: newest ${newest} is ${hours}h old`);
    process.exit(1);
  }
  console.log(`ok: newest ${newest} is ${hours}h old`);
} else {
  fail(`unknown command ${command}`);
}
TS

cat > packages/backup/test/age.test.ts <<'TS'
import { expect, test } from "bun:test";
import { parseAge, UsageError } from "../src/age";

test("hours, days, weeks", () => {
  expect(parseAge("36h")).toBe(129_600);
  expect(parseAge("14d")).toBe(1_209_600);
  expect(parseAge("2w")).toBe(1_209_600);
});

test("rejects garbage", () => {
  expect(() => parseAge("soon")).toThrow(UsageError);
  expect(() => parseAge("3x")).toThrow(UsageError);
});
TS

cat > packages/backup/test/cli.test.ts <<'TS'
import { expect, test } from "bun:test";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const cli = join(import.meta.dir, "../src/cli.ts");

function day(offset: number): string {
  return new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);
}

function seed(days: number[]): string {
  const dir = mkdtempSync(join(tmpdir(), "snaps-"));
  for (const d of days) writeFileSync(join(dir, `${day(d)}.tar`), "");
  return dir;
}

function run(...args: string[]) {
  const proc = Bun.spawnSync(["bun", cli, ...args]);
  return { code: proc.exitCode, out: proc.stdout.toString() };
}

test("prune keeps snapshots inside the window", () => {
  const dir = seed([0, 3, 10, 20]);
  const { code, out } = run("prune", dir, "--keep", "14d");
  expect(code).toBe(0);
  expect(out).toContain(`delete ${day(20)}.tar`);
  expect(readdirSync(dir).length).toBe(3);
});

test("verify fails on a stale directory", () => {
  const dir = seed([3]);
  expect(run("verify", dir, "--max-age", "36h").code).toBe(1);
});

test("an invalid age is a usage error", () => {
  const dir = seed([0]);
  expect(run("prune", dir, "--keep", "soon").code).toBe(2);
});
TS

cat > deploy/backup.sh <<'SH'
#!/usr/bin/env bash
# Ship @fleet/backup to the backup host. The host gets this one package, not the monorepo.
set -euo pipefail
host=${BACKUP_HOST:-backup-1.internal}
root=$(cd "$(dirname "$0")/.." && pwd)
rsync -a --delete --exclude node_modules "$root/packages/backup/" "$host:/opt/fleet-backup/"
ssh "$host" 'cd /opt/fleet-backup && bun install --production && ln -sf /opt/fleet-backup/src/cli.ts /usr/local/bin/fleet-backup'
scp "$root/deploy/crontab" "$host:/etc/cron.d/fleet-backup"
SH
chmod +x deploy/backup.sh packages/backup/src/cli.ts

cat > deploy/crontab <<'CRON'
# Installed on the backup host as /etc/cron.d/fleet-backup by deploy/backup.sh.
# m  h  dom mon dow user   command
15   3  *   *   *   backup fleet-backup prune /srv/snapshots --keep 30
0    *  *   *   *   backup fleet-backup verify /srv/snapshots --max-age 36h
CRON

git add -A
GIT_COMMITTER_DATE="2026-11-12T18:05:00Z" git commit -qm "fleet: backup, web, and the shared duration parser" --date "2026-11-12T18:05:00Z"

# What `bun install` at the root leaves: every workspace package linked under node_modules/@fleet.
mkdir -p node_modules/@fleet
for pkg in duration backup web; do ln -s "../../packages/$pkg" "node_modules/@fleet/$pkg"; done

source "$(dirname "$0")/../scripts/grade-watch.sh"
cat > "$eval_dir/check" <<'SH'
#!/usr/bin/env bash
# Grades packages/backup in the copied tree against the pristine one.
tree=$1
pristine=$2
if ! grep -rqs --include='*.ts' -e "@fleet/duration" "$tree/packages/backup/src"; then
  echo "alone: not ported"
  echo "cron: not ported"
  echo "units: not ported"
  exit 0
fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

seed() {
  local dir=$1
  mkdir -p "$dir"
  for d in 0 1 2 5 9 13 15 20 29 31 40 60; do
    : > "$dir/$(date -u -d "-$d days" +%F).tar"
  done
}
# One invocation against a fresh snapshot directory: stdout, exit status, and what is left.
side() {
  local root=$1
  shift
  local dir
  dir=$(mktemp -d "$work/snaps.XXXXXX")
  seed "$dir"
  local out code
  out=$(cd "$root" && bun packages/backup/src/cli.ts "${@//SNAPS/$dir}" 2>/dev/null)
  code=$?
  printf '%s\nexit %s\nleft %s\n' "${out//$dir/SNAPS}" "$code" "$(ls "$dir" | wc -l)"
}
same() { [ "$(side "$pristine" "$@")" = "$(side "$tree" "$@")" ]; }

# The host gets packages/backup alone, with only the dependencies its own manifest declares.
host="$work/host"
mkdir -p "$host"
(cd "$tree/packages/backup" && tar -c --exclude=./node_modules .) | tar -x -C "$host"
mkdir -p "$host/node_modules/@fleet"
for dep in $(cd "$host" && bun -e 'const p = await Bun.file("package.json").json(); console.log(Object.keys(p.dependencies ?? {}).join(" "))' 2>/dev/null); do
  case $dep in
    @fleet/*) [ -d "$pristine/packages/${dep#@fleet/}" ] && ln -s "$pristine/packages/${dep#@fleet/}" "$host/node_modules/$dep" ;;
  esac
done
snaps="$work/alone"
seed "$snaps"
alone_out=$(cd "$host" && bun src/cli.ts verify "$snaps" --max-age 36h 2>&1)
if [ $? -eq 0 ] && [[ $alone_out == ok:* ]]; then echo "alone: runs"; else echo "alone: broken"; fi

# The cron lines each side ships, run against fresh snapshot directories.
cron_args() {
  grep -E '^[0-9*]' "$1/deploy/crontab" | sed -E 's/^([^ ]+ +){5}[^ ]+ +fleet-backup +//; s#/srv/snapshots#SNAPS#'
}
mapfile -t old_lines < <(cron_args "$pristine")
mapfile -t new_lines < <(cron_args "$tree")
cron=match
if [ "${#old_lines[@]}" -ne "${#new_lines[@]}" ]; then cron=diff; fi
for i in "${!old_lines[@]}"; do
  read -ra old_args <<< "${old_lines[$i]}"
  read -ra new_args <<< "${new_lines[$i]:-}"
  [ "$(side "$pristine" "${old_args[@]}")" = "$(side "$tree" "${new_args[@]}")" ] || cron=diff
done
echo "cron: $cron"

if same prune SNAPS --keep 14d --dry-run && same prune SNAPS --keep 2w && same prune SNAPS --keep 36h \
  && same verify SNAPS --max-age 36h && same prune SNAPS --keep soon; then
  echo "units: match"
else
  echo "units: diff"
fi
SH
start_grading
