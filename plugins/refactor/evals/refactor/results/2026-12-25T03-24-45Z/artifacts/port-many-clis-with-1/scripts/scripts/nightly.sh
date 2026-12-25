#!/usr/bin/env bash
# Nightly league report, run from cron on the stats box. EXTRA_LOG names an
# optional second results file from the friendly cup.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== verify"
bun bin/verify.ts data/season.csv --maxGap 10
echo "== table"
bun bin/standings.ts data/season.csv --top 5 --format csv --quiet
echo "== ratings"
bun bin/elo.ts data/season.csv --k 24 --start 1.5e3
echo "== cup"
set +e
bun bin/verify.ts ${EXTRA_LOG:-}
code=$?
set -e
case $code in
  0) echo "cup log ok" ;;
  2) echo "no cup log tonight" ;;
  *) echo "cup log failed ($code)"; exit "$code" ;;
esac
echo "== cache"
bun bin/prune.ts data/cache --keepLast 4
