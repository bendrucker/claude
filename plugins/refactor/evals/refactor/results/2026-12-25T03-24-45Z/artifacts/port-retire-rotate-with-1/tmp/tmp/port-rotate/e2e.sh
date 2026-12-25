#!/usr/bin/env bash
# Runs the nightly, cron and README commands from HEAD and from the working tree on identical trees.
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
mkdir "$work/head"
git -C "$repo" archive HEAD | tar -x -C "$work/head"
seed() {
  for d in web legal edge lab db; do
    mkdir -p "$1/$d"
    for i in 01 02 03 04 05 06 07 08 09; do touch "$1/$d/$d-a-202611$i.tar.gz" "$1/$d/$d-b-202611$i.tar.gz"; done
    touch "$1/$d/$d-a-20261101.tar.gz.hold"
  done
}
for side in old new; do
  seed "$work/$side"
  if [ $side = old ]; then
    cd "$work/head"; rotate=(bin/rotate.sh)
  else
    cd "$repo"; rotate=(bun src/rotate.ts)
  fi
  {
    BACKUP_ROOT="$work/$side" ops/nightly.sh
    "${rotate[@]}" -n -k 4 "$work/$side/db"
    "${rotate[@]}" -k 4 "$work/$side/db"
    (cd "$work/$side" && find . -type f | sort)
  } > "$work/$side.out" 2>&1
done
diff "$work/old.out" "$work/new.out" && echo "identical: $(wc -l < "$work/new.out") lines"
head -5 "$work/new.out"
rm -rf "$work"
