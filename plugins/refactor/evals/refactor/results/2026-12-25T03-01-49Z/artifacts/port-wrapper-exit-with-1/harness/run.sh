#!/usr/bin/env bash
# Run one side of the digest port on a log and print what it wrote to stdout,
# then its exit status, so the diff sees both in one stream.
set -u
side=$1
log=$2
case $side in
  old) out=$(bash legacy/digest.sh "$log" 2>/dev/null) ;;
  new) out=$(bun src/digest.ts "$log" 2>/dev/null) ;;
  *) echo "usage: run.sh old|new <log>" >&2; exit 64 ;;
esac
code=$?
printf '%s\nexit %d\n' "$out" "$code"
exit "$code"
