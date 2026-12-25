#!/usr/bin/env bash
# fx <amount> <currency>: convert US dollars with the rates table named by FX_RATES
set -euo pipefail
rates=${FX_RATES:-}
[ -n "$rates" ] || { echo "fx: FX_RATES is not set" >&2; exit 2; }
[ -r "$rates" ] || { echo "fx: cannot read $rates" >&2; exit 2; }
amount=${1:-0}
to=${2:-}
rate=$(awk -v c="$to" '$1 == c { print $2 }' "$rates")
[ -n "$rate" ] || { echo "fx: no rate for $to" >&2; exit 1; }
awk -v a="$amount" -v r="$rate" -v c="$to" 'BEGIN { printf "%.2f %s\n", a * r, c }'
