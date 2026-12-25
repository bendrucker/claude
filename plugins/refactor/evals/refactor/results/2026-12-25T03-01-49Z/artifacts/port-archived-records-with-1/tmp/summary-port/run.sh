#!/usr/bin/env bash
# Differential run of legacy/summary.py against bin/summary. Run from the repo root.
set -euo pipefail
python3 -I tmp/summary-port/corpus.py
wrap() { printf 'bash -c '\''mapfile -d "" -t a < "$1"; exec %s "${a[@]}"'\'' _ {}' "$1"; }
rm -rf tmp/summary-port/out
bun /srv/claude-eval/hill-climb-o8rJzP/plugins/refactor/skills/port/scripts/diff-run.ts \
  --old "$(wrap 'python3 legacy/summary.py')" --new "$(wrap bin/summary)" \
  --out tmp/summary-port/out tmp/summary-port/cases/*
