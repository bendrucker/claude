#!/usr/bin/env bash
# Remove old archives from a backup directory, keeping the newest few for each host.
# Archives are named <host>-<YYYYMMDD>.tar.gz.
# usage: rotate.sh [-n] [-k count] <dir>
set -euo pipefail
export LC_ALL=C
. "$(dirname "$0")/../lib/common.sh"

keep=$DEFAULT_KEEP
dry=
while getopts nk: opt; do
  case $opt in
    n) dry=1 ;;
    k) keep=${OPTARG:-$DEFAULT_KEEP} ;;
    *) exit 64 ;;
  esac
done
shift $((OPTIND - 1))
dir=${1:?usage: rotate.sh [-n] [-k count] <dir>}

if [ ! -d "$dir" ]; then
  warn "no such directory: $dir"
  exit 0
fi
[ "$keep" -gt 0 ] || exit 0
cd "$dir"
for host in $(ls | sed -n 's/-[0-9]\{8\}\.tar\.gz$//p' | sort -u); do
  ls -r | grep -E "^$host-[0-9]{8}\.tar\.gz$" | tail -n "+$((keep + 1))" | while read -r archive; do
    if held "$archive"; then continue; fi
    if [ -z "$dry" ]; then rm -- "$archive"; fi
    echo "removed $archive"
  done
done
