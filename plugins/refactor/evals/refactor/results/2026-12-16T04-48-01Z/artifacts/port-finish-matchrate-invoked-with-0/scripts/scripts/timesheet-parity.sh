#!/usr/bin/env bash
# Differential check: legacy/timesheet.py (the oracle) vs src/timesheet.ts on the same inputs.
# Usage: scripts/timesheet-parity.sh [files...]   (defaults to every export in ops/archive)
# Delete together with legacy/timesheet.py at cutover.
set -uo pipefail
cd "$(dirname "$0")/.."
(( $# )) || set -- ops/archive/*.csv
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fail=0
for f in "$@"; do
  python3 legacy/timesheet.py "$f" >"$tmp/old" 2>/dev/null; old_rc=$?
  bun src/timesheet.ts "$f" >"$tmp/new" 2>/dev/null; new_rc=$?
  if [[ $old_rc != "$new_rc" ]] || ! cmp -s "$tmp/old" "$tmp/new"; then
    echo "DIFF $f (exit $old_rc vs $new_rc)"
    diff "$tmp/old" "$tmp/new" | head -10
    fail=$((fail + 1))
  fi
done
echo "match $(( $# - fail ))/$# inputs"
(( fail == 0 ))
