#!/usr/bin/env bash
# Run on the 1st: archive last month's logs and mail the rollup of everything kept.
set -euo pipefail
cd "$(dirname "$0")/.."
month=$(date -d "last month" +%Y-%m)
mkdir -p logs/archive
mv logs/current/"$month"-*.jsonl logs/archive/ 2>/dev/null || true
bin/rollup logs/archive logs/current | mail -s "edge rollup $month" ops@example.com
