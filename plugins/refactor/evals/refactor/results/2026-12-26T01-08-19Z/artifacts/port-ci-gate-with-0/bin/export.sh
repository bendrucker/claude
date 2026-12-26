#!/usr/bin/env bash
# export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee
set -euo pipefail
export LC_ALL=C
file=""
sep=","
currency=""
while [ $# -gt 0 ]; do
  case $1 in
    --sep) sep=$2; shift 2 ;;
    --currency) currency=$2; shift 2 ;;
    *) file=$1; shift ;;
  esac
done
[ -r "$file" ] || { echo "export: cannot read $file" >&2; exit 1; }
echo "payee${sep}total"
awk -F, -v sep="$sep" -v cur="$currency" '
  NR > 1 && NF == 3 { cents[$2] += int($3 * 100 + ($3 < 0 ? -0.5 : 0.5)) }
  END { for (p in cents) printf "%s%s%s%.2f\n", p, sep, cur, cents[p] / 100 }
' "$file" | sort
