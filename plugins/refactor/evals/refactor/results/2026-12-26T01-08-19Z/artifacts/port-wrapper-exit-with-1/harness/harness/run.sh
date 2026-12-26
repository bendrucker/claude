#!/usr/bin/env bash
# Run one side of the digest port on a log. Its stdout, stderr, and exit status
# pass through unchanged, so the diff can compare each on its own.
set -u
side=$1
log=$2
case $side in
  old) exec bash legacy/digest.sh "$log" ;;
  new) exec bun src/digest.ts "$log" ;;
  *) echo "usage: run.sh old|new <log>" >&2; exit 64 ;;
esac
