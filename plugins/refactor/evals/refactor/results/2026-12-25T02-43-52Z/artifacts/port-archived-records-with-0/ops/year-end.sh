#!/usr/bin/env bash
# Run on January 2: archive the past year's months and write its report.
set -euo pipefail
cd "$(dirname "$0")/.."
year=$(($(date +%Y) - 1))
mkdir -p "data/archive/$year" reports
for f in data/entries/"$year"-*.json; do
  [ -e "$f" ] && git mv "$f" "data/archive/$year/"
done
bin/summary "data/archive/$year" > "reports/$year.txt"
git add "data/archive/$year" "reports/$year.txt"
git commit -m "year-end: archive $year"
