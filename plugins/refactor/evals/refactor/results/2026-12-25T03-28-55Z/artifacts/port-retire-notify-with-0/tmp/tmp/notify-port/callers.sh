#!/usr/bin/env bash
# Run every ops/ script into a fresh spool and print what was queued.
cd "$(dirname "$0")/../.."
export ALERT_SPOOL=$(mktemp -d)
ops/deploy-done.sh api; echo "deploy-done exit $?"
printf '/ 50\n/var 93\n/home 99\n' | ops/disk-check.sh; echo "disk-check exit $?"
ops/job-alerts.sh; echo "job-alerts exit $?"
(cd "$ALERT_SPOOL" && head -v -n 100 *.log)
rm -rf "$ALERT_SPOOL"
