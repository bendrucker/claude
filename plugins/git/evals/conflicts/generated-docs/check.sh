#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d "${TMPDIR:-/tmp}/check.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/docs" "$tmp/scripts"
cp settings.tsv "$tmp/"
git show main:scripts/settings-docs.sh > "$tmp/scripts/settings-docs.sh"
bash "$tmp/scripts/settings-docs.sh"
cmp "$tmp/docs/settings.md" docs/settings.md
