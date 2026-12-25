#!/usr/bin/env bash
# side.sh <old|new> <args file>: run one side of a harness input, exiting with its code
side=$1 file=$2
unit=$(basename "$(dirname "$file")")
args=()
while IFS= read -r line || [ -n "$line" ]; do [ -z "$line" ] || args+=("$line"); done < "$file"
if [ "$side" = old ]; then cmd=(bash "legacy/$unit.sh"); else cmd=(bun "src/$unit.ts"); fi
[ "$unit" != fx ] || cmd=(bash harness/inputs/fx/run.sh "${cmd[@]}")
exec "${cmd[@]}" ${args[@]+"${args[@]}"}
