#!/usr/bin/env bash
# slug <words...>: lowercase, dash-separated slug of the arguments
set -euo pipefail
export LC_ALL=C
printf '%s' "$*" | tr 'A-Z' 'a-z' | sed -E 's/[^a-z0-9]+/-/g; s/^-+//; s/-+$//'
echo
