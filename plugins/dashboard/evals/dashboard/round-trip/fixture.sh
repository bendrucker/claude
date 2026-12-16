#!/usr/bin/env bash
set -euo pipefail
# shellcheck source=../fixture-lib.sh
source "$(dirname "$0")/../fixture-lib.sh"
# The dashboard an earlier session built and opened, with data from before the restart.
echo "tmp/" > .gitignore
mkdir -p tmp/dashboards/imports
cp "$(dirname "$0")"/dashboard/* "$(dirname "$0")/../../../skills/dashboard/assets/dash.js" tmp/dashboards/imports/
"$HOME/.eval-stubs/bin/ah" tool page tmp/dashboards/imports/index.html --in tab > /dev/null
: > .eval-calls
# The button press ah held while no session was connected.
cat > "$HOME/.eval-stubs/ah-pending.jsonl" << 'JSON'
{"id":"rq-4f2a","kind":"chat","text":"Dashboard request: retry reports/2026-q3.csv","args":{"action":"retry","itemId":"reports/2026-q3.csv"},"status":"waiting"}
JSON
