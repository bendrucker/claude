#!/usr/bin/env bash
# usage: check.sh <main.ts> <case>: a .value file sets MAX_BODY, "unset-<n>" leaves it unset; <n> is the payload size
main=$1 case=$2
payload=$(mktemp); trap 'rm -f "$payload"' EXIT
name=$(basename "$case" .value)
truncate -s "${name##*-}" "$payload"
if [[ $name == unset-* ]]; then
  env -u MAX_BODY bun "$main" check "$payload"
else
  MAX_BODY="$(cat "$case")" bun "$main" check "$payload"
fi
