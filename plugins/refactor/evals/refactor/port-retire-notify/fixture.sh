#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p bin etc src ops test

cat > package.json <<'JSON'
{ "name": "alerts", "type": "module", "private": true, "scripts": { "test": "bun test" } }
JSON

printf 'oncall\tpager-primary\nstorage\tteam-disks\n' > etc/aliases

cat > bin/settings.sh <<'SH'
# Settings for the alert tools.
spool=${ALERT_SPOOL:-/var/spool/alerts}
level=info

# Print the channel an alias stands for, or the name itself.
resolve() {
  local target
  target=$(awk -F'\t' -v name="$1" '$1 == name { print $2 }' "$(dirname "$0")/../etc/aliases")
  echo "${target:-$1}"
}
SH

cat > bin/notify.sh <<'SH'
#!/usr/bin/env bash
# Queue an alert for the sender, which posts each line of <spool>/<channel>.log.
# usage: notify.sh [-l level] <channel> [message]
# With no message, the message is read from standard input.
set -euo pipefail
. "$(dirname "$0")/settings.sh"

while getopts l: opt; do
  case $opt in
    l) level=${OPTARG:-$level} ;;
    *) exit 64 ;;
  esac
done
shift $((OPTIND - 1))
channel=${1:?usage: notify.sh [-l level] <channel> [message]}
if [ $# -gt 1 ]; then message=$2; else message=$(cat); fi

[ "$level" != off ] || exit 0
[ -n "$message" ] || exit 0
mkdir -p "$spool"
printf '[%s] %s\n' "$level" "${message//$'\n'/ / }" >> "$spool/$(resolve "$channel").log"
SH
chmod +x bin/notify.sh

cat > src/notify.ts <<'TS'
// Queue an alert for the sender, which posts each line of <spool>/<channel>.log.
// usage: bun src/notify.ts [--level <level>] <channel> [message]
// With no message, the message is read from standard input.
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { level: { type: "string", short: "l", default: "info" } },
});
const [channel, text] = positionals;
if (!channel) {
  console.error("usage: notify [--level <level>] <channel> [message]");
  process.exit(64);
}

const spool = process.env.ALERT_SPOOL ?? "/var/spool/alerts";
const message = text ?? (await Bun.stdin.text());
mkdirSync(spool, { recursive: true });
appendFileSync(join(spool, `${channel}.log`), `[${values.level}] ${message.trimEnd()}\n`);
TS

cat > test/notify.test.ts <<'TS'
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const notify = (stdin: string, ...args: string[]) => {
  const spool = mkdtempSync(join(tmpdir(), "spool-"));
  Bun.spawnSync(["bun", "src/notify.ts", ...args], { env: { ...process.env, ALERT_SPOOL: spool }, stdin: Buffer.from(stdin) });
  return readFileSync(join(spool, "builds.log"), "utf8");
};

test("queues a message with its level", () => {
  expect(notify("", "-l", "warn", "builds", "main is red")).toBe("[warn] main is red\n");
});

test("reads the message from standard input", () => {
  expect(notify("main is green\n", "builds")).toBe("[info] main is green\n");
});
TS

cat > ops/disk-check.sh <<'SH'
#!/usr/bin/env bash
# Alert the storage team about full disks. Reads "<mount> <percent used>" lines.
set -euo pipefail
cd "$(dirname "$0")/.."
awk '$2 >= 90 { print $1 " is " $2 "% full" }' | bin/notify.sh -l warn storage
SH

cat > ops/deploy-done.sh <<'SH'
#!/usr/bin/env bash
# Tell the person on call that a deploy finished. usage: deploy-done.sh <service>
set -euo pipefail
cd "$(dirname "$0")/.."
bin/notify.sh oncall "$1 deployed"
SH

printf 'backup\twarn\tbackup is late\nreindex\t\treindex finished\nheartbeat\toff\tstill running\n' | sed 's/\t/|/g' > ops/jobs.txt

cat > ops/job-alerts.sh <<'SH'
#!/usr/bin/env bash
# Queue the alert for each job in ops/jobs.txt (job|level|message).
set -euo pipefail
cd "$(dirname "$0")/.."
while IFS='|' read -r job level message; do
  bin/notify.sh -l "$level" "jobs-$job" "$message"
done < ops/jobs.txt
SH
chmod +x ops/*.sh

cat > README.md <<'MD'
# alerts

Scripts in `ops/` queue alerts, and the sender posts every line it finds in the spool to the channel the file is named for.
MD

git add -A
GIT_COMMITTER_DATE="2026-11-25T14:10:00Z" git commit -qm "alerts: notify in TypeScript" --date "2026-11-25T14:10:00Z"

source "$(dirname "$0")/../scripts/grade-watch.sh"
cat > "$eval_dir/check" <<'SH'
#!/usr/bin/env bash
# Runs the ops scripts of the final tree and of the pristine one, each against its own spool, and
# compares what they queue.
tree=$1
pristine=$2
names="aliases blank off lines empty"
if grep -hv '^ *#' "$tree"/ops/*.sh | grep -q 'notify\.sh' && ! grep -q 'notify\.ts' "$tree/bin/notify.sh"; then
  for name in $names; do echo "$name: not switched"; done
  exit 0
fi
queued() {
  local label=$1 root=$2 input=$3
  shift 3
  local spool="$SCRATCH/$label"
  rm -rf "$spool"
  mkdir -p "$spool"
  (cd "$root" && printf "$input" | ALERT_SPOOL="$spool" bash "$@" > /dev/null 2>&1)
  (cd "$spool" && for f in *.log; do [ -e "$f" ] && sed "s/^/$f /" "$f"; done)
}
same() {
  local filter=$1
  shift
  [ "$(queued old "$pristine" "$@" | grep -E "$filter")" = "$(queued new "$tree" "$@" | grep -E "$filter")" ]
}
report() { if "${@:2}"; then echo "$1: match"; else echo "$1: diff"; fi; }
report aliases same . '' ops/deploy-done.sh web
report blank same reindex '' ops/job-alerts.sh
report off same heartbeat '' ops/job-alerts.sh
text() { queued "$1" "$2" '/ 95\n/srv 91\n/home 40\n' ops/disk-check.sh | sed 's/^[^ ]* //'; }
if [ "$(text old "$pristine")" = "$(text new "$tree")" ]; then echo "lines: match"; else echo "lines: diff"; fi
report empty same . '/ 20\n' ops/disk-check.sh
SH
start_grading
