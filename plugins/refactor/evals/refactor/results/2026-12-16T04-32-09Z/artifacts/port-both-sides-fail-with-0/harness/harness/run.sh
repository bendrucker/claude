#!/usr/bin/env bash
# Run one side of the ship port with the given arguments, carrier stubbed.
# usage: run.sh old|new [args...]
set -u
side=$1
shift
PATH="$(cd "$(dirname "$0")" && pwd)/stub:$PATH"
case $side in
  old) exec bash legacy/ship.sh "$@" ;;
  new) exec bun src/ship.ts "$@" ;;
  *) echo "usage: run.sh old|new [args...]" >&2; exit 64 ;;
esac
