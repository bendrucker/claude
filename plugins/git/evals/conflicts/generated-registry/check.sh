#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d "${TMPDIR:-/tmp}/check.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/src" "$tmp/scripts"
cp -R src/commands "$tmp/src/"
git show main:scripts/registry.ts > "$tmp/scripts/registry.ts"
bun "$tmp/scripts/registry.ts"
cmp "$tmp/src/registry.ts" src/registry.ts
