#!/usr/bin/env bash
# Load cells from a CSV export (ref,contents per line) into a sheet.
# usage: import.sh <export.csv> [sheet.tsv]
set -euo pipefail
cd "$(dirname "$0")/.."
sheet=${2:-data/sheet.tsv}
while IFS=, read -r ref contents; do
  [ "$ref" = ref ] && continue
  bun bin/cell.ts set "$ref" -v "$contents" -f "$sheet" > /dev/null
done < "$1"
echo "imported $(grep -c . "$sheet") cells into $sheet"
