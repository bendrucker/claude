#!/usr/bin/env bash
# Weekly digest for the club mailing list, tuned by config/league.conf.
set -euo pipefail
cd "$(dirname "$0")/.."

while IFS='=' read -r key value; do
  # The club laptop saves this file with CRLF endings, and bin/ rejects "40\r".
  value=${value//[[:space:]]/}
  case $key in
    prune_max_age) max_age=$value ;;
    elo_k) elo_k=$value ;;
  esac
done < config/league.conf
echo "== ratings"
bun bin/elo.ts data/season.csv --k "$elo_k"
echo "== snapshots to archive"
bun bin/prune.ts data/cache --max-age "$max_age" --dry-run
