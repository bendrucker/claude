#!/usr/bin/env bash
# Differential run of bin/export.sh against src/export.ts. Run from the repository root.
R=/srv/claude-eval/hill-climb-P9sq3y/plugins/refactor/skills/port/scripts/diff-run.ts
c=tmp/export-port/cases
n=0
for f in "" "--sep ';'" "--sep '\t'" "--sep ' '" "--sep '\n'" "--sep '\x41\101\\\\'" "--sep '|' --currency '\$'" "--currency '€'" "--currency 'a\tb'" "--sep '\xff' --currency é" "--sep --currency" "--sep a --sep b" "--sep" "--sep a --currency"; do
  n=$((n+1)); echo "== flags: $f"
  bun "$R" --old "bin/export.sh {} $f" --new "bun src/export.ts {} $f" --out "tmp/export-port/out/$n" $c/* $c/missing.csv
done
