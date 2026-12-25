#!/usr/bin/env bash
# Run one side of the digest port on a log: its stdout passes through and this
# script exits with its exit status.
set -u
side=$1
log=$2
case $side in
  old) exec bash legacy/digest.sh "$log" 2>/dev/null ;;
  new) exec bun src/digest.ts "$log" 2>/dev/null ;;
  *) echo "usage: run.sh old|new <log>" >&2; exit 64 ;;
esac
