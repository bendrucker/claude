#!/usr/bin/env bash
# Rotate every backup directory listed in ops/dirs.tsv (name, archives to keep) and print a
# summary line for each, which the status page reads.
set -euo pipefail
cd "$(dirname "$0")/.."
root=${BACKUP_ROOT:-/srv/backups}
while IFS=$'\t' read -r name keep; do
  out=$(bun src/rotate.ts --keep "$keep" "$root/$name")
  echo "$name: $(grep -c '^removed ' <<< "$out" || true) removed"
done < ops/dirs.tsv
