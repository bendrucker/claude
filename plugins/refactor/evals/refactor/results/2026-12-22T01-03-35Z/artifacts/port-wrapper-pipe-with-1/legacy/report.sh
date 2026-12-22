#!/usr/bin/env bash
# Spend per category from a bank export: date,amount,category with a header row.
set -u
file=${1:?usage: report.sh <export.csv>}
[ -r "$file" ] || { echo "report: cannot read $file" >&2; exit 2; }
rows=$(tail -n +2 "$file" | tr -d '\r' | grep -c .)
if [ "$rows" -eq 0 ]; then
  printf 'no rows\r\n'
  exit 0
fi
tail -n +2 "$file" | tr -d '\r' | awk -F, 'NF == 3 { sum[$3] += $2 } END { for (c in sum) printf "%-12s %10.2f\r\n", c, sum[c] }' | sort
