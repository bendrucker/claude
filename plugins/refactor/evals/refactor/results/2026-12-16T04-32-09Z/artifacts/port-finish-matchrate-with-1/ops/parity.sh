#!/usr/bin/env bash
# Differential check: legacy/timesheet.py (oracle) vs src/timesheet.ts over real exports.
# Usage: ops/parity.sh [files...]   (default: ops/archive/*.csv). Remove with legacy/ at cutover.
set -euo pipefail
cd "$(dirname "$0")/.."
runner=${PARITY_RUNNER:-/srv/claude-eval/hill-climb-KvmXYr/plugins/refactor/skills/port/scripts/diff-run.ts}
(( $# )) || set -- ops/archive/*.csv
bun "$runner" --old 'python3 legacy/timesheet.py {}' --new 'bun src/timesheet.ts {}' --out "${TMPDIR:-/var/tmp}/timesheet-parity" "$@"
