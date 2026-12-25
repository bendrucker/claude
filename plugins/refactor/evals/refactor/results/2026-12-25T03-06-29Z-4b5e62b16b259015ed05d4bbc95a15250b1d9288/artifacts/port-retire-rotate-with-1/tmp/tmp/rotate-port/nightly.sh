#!/usr/bin/env bash
# usage: nightly.sh <old|new>  — runs ops/nightly.sh from HEAD or from the working tree on a fresh backup root.
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/repo" "$work/root"
if [ "$1" = old ]; then
  git -C "$repo" archive HEAD | tar -x -C "$work/repo"
else
  cp -r "$repo"/{bin,lib,ops,src} "$work/repo"
fi
for name in web legal edge lab; do
  mkdir "$work/root/$name"
  for day in 01 02 03 04 05 06 07 08 09 10; do touch "$work/root/$name/alpha-202611$day.tar.gz"; done
  touch "$work/root/$name/alpha-20261101.tar.gz.hold"
done
status=0
BACKUP_ROOT="$work/root" "$work/repo/ops/nightly.sh" || status=$?
(cd "$work/root" && find . -type f | LC_ALL=C sort)
exit $status
