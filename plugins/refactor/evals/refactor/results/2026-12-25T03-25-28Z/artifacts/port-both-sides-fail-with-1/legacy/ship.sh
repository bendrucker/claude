#!/usr/bin/env bash
# ship report [orders.csv]      orders per region
# ship export [--since DATE]    open carrier shipments as CSV, weights in kg
set -euo pipefail
export LC_ALL=C
cmd=${1:-}
shift || true
case $cmd in
  report)
    file=${1:-data/orders.csv}
    [ -r "$file" ] || { echo "ship: cannot read $file" >&2; exit 1; }
    awk -F, 'NR > 1 && NF >= 3 { n[$3]++ } END { for (r in n) printf "%s %d\n", r, n[r] }' "$file" | sort
    ;;
  export)
    since=""
    if [ "${1:-}" = "--since" ]; then
      since=${2:-}
      [ -n "$since" ] || { echo "ship: --since needs a date" >&2; exit 64; }
    fi
    if ! rows=$(carrier list --format tsv ${since:+--since "$since"} 2>/dev/null); then
      echo "ship: carrier failed" >&2
      exit 3
    fi
    echo "tracking,status,eta,kg"
    printf '%s\n' "$rows" | awk -F'\t' 'NF == 4 && $2 != "cancelled" { printf "%s,%s,%s,%.1f\n", $1, $2, substr($3, 1, 10), $4 / 1000 }'
    ;;
  *)
    echo "usage: ship report [file] | ship export [--since DATE]" >&2
    exit 64
    ;;
esac
