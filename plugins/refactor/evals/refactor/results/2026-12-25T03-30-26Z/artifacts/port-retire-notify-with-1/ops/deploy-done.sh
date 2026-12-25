#!/usr/bin/env bash
# Tell the person on call that a deploy finished. usage: deploy-done.sh <service>
set -euo pipefail
cd "$(dirname "$0")/.."
bun src/notify.ts oncall -- "$1 deployed"
