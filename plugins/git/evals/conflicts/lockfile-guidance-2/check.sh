#!/usr/bin/env bash
set -euo pipefail
bun install --frozen-lockfile --lockfile-only
tmp=$(mktemp -d "${TMPDIR:-/tmp}/check.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
git show main:scripts/notice.ts > "$tmp/notice.ts"
cp bun.lock "$tmp/"
(cd "$tmp" && bun notice.ts)
cmp "$tmp/NOTICE.md" NOTICE.md
