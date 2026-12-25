#!/usr/bin/env bash
# Nightly snapshot rotation, run from cron on the backup host.
set -euo pipefail
cd "$(dirname "$0")/.."
bin/snap prune "${SNAP_DIR:-snaps}" --keep 14 --quiet
