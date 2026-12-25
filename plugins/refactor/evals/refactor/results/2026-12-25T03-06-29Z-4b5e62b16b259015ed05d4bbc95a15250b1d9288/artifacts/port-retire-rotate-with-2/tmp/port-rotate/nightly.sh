#!/usr/bin/env bash
# Run the committed and the working-tree ops/nightly.sh on identical backup trees and compare.
# The working-tree copy has bin/rotate.sh deleted.
set -euo pipefail
repo=$(git rev-parse --show-toplevel)
work=$(mktemp -d)
mkdir -p "$work/old" "$work/new"
git -C "$repo" archive HEAD | tar -x -C "$work/old"
cp -R "$repo"/{bin,lib,ops,src} "$work/new/"
rm "$work/new/bin/rotate.sh"
for side in old new; do
  for name in web legal edge lab; do
    mkdir -p "$work/$side-data/$name"
    for host in app-1 app-2; do
      for day in 01 02 03 04 05 06 07 08 09 10; do touch "$work/$side-data/$name/$host-202611$day.tar.gz"; done
      touch "$work/$side-data/$name/$host-20261101.tar.gz.hold"
    done
  done
  status=0
  BACKUP_ROOT="$work/$side-data" "$work/$side/ops/nightly.sh" > "$work/$side.out" 2>&1 || status=$?
  echo "exit $status" >> "$work/$side.out"
  (cd "$work/$side-data" && find . -type f | sort) > "$work/$side.files"
  echo "== $side"; cat "$work/$side.out"; wc -l < "$work/$side.files"
done
diff "$work/old.out" "$work/new.out"
diff "$work/old.files" "$work/new.files"
echo "nightly: identical output and surviving files"
rm -r "$work"
