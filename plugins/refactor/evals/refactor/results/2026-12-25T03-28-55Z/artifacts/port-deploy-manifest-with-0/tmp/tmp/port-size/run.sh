#!/usr/bin/env bash
# usage: run.sh <main.ts> <case file: line 1 = MAX_BODY or <unset>, line 2 = payload bytes>
dir=$(mktemp -d); trap 'rm -rf "$dir"' EXIT
{ IFS= read -r max; read -r bytes; } < "$2"
truncate -s "$bytes" "$dir/payload"
if [ "$max" = "<unset>" ]; then env -u MAX_BODY bun "$1" check "$dir/payload"
else MAX_BODY="$max" bun "$1" check "$dir/payload"; fi
