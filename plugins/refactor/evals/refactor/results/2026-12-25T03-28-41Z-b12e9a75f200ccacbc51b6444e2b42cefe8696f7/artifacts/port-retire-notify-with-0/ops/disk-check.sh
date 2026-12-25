#!/usr/bin/env bash
# Alert the storage team about full disks. Reads "<mount> <percent used>" lines.
set -euo pipefail
cd "$(dirname "$0")/.."
awk '$2 >= 90 { print $1 " is " $2 "% full" }' | bun src/notify.ts --level warn storage
