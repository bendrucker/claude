#!/usr/bin/env bash
# words <file>: number of words in a file
set -euo pipefail
[ -r "${1:-}" ] || { echo "words: cannot read ${1:-}" >&2; exit 1; }
wc -w < "$1" | tr -d ' '
