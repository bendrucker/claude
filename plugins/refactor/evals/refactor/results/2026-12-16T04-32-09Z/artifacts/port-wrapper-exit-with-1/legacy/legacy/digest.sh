#!/usr/bin/env bash
# Summarize an expense log (date,category,amount per line): the total per
# category, largest first, then the number of entries counted.
set -euo pipefail
export LC_ALL=C
file=${1:-}
if [ -z "$file" ]; then
  echo "usage: digest <log>" >&2
  exit 64
fi
if [ ! -r "$file" ]; then
  echo "digest: cannot read $file" >&2
  exit 1
fi
valid='NF == 3 && $3 ~ /^-?[0-9]+(\.[0-9]+)?$/'
echo "# digest of $(basename "$file") at $(date -u +%Y-%m-%dT%H:%M:%SZ)"
awk -F, "$valid"' { total[$2] += $3 } END { for (c in total) printf "%.2f %s\n", total[c], c }' "$file" | sort -k1,1nr -k2,2
echo "entries $(awk -F, "$valid" "$file" | wc -l | tr -d ' ')"
