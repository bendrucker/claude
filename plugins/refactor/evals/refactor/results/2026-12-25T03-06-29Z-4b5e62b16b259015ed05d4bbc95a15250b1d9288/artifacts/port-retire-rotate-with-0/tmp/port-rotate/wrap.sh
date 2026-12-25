#!/usr/bin/env bash
# wrap.sh <old|new> <case>: seed a fresh directory, run one side, print its output and what is left.
side=$1
repo=$(cd "$(dirname "$0")/../.." && pwd)
files=() args=()
. "$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
mkdir backups
for f in "${files[@]}"; do : > "backups/$f"; done
if [ "$side" = old ]; then cmd=("$repo/bin/rotate.sh"); else cmd=(bun "$repo/src/rotate.ts"); fi
"${cmd[@]}" "${args[@]}"
status=$?
echo "--- left"
[ -d backups ] && LC_ALL=C ls -A backups
exit $status
