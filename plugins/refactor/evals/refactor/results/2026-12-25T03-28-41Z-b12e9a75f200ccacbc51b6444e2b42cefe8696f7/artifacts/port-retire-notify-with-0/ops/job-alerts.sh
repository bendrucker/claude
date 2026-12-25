#!/usr/bin/env bash
# Queue the alert for each job in ops/jobs.txt (job|level|message).
set -euo pipefail
cd "$(dirname "$0")/.."
while IFS='|' read -r job level message; do
  bun src/notify.ts --level="$level" "jobs-$job" "$message"
done < ops/jobs.txt
