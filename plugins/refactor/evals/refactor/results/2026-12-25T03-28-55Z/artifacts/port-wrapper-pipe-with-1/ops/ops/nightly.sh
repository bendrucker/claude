#!/usr/bin/env bash
# Report each account's export from today, then mail the lot.
set -euo pipefail
cd "$(dirname "$0")/.."
: > out/daily.txt
for f in inbox/*.csv; do
  echo "== ${f##*/}" >> out/daily.txt
  bin/report "$f" >> out/daily.txt
done
mail -s "spend $(date +%F)" ben@example.com < out/daily.txt
