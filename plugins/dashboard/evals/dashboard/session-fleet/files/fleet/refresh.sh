#!/usr/bin/env bash
set -euo pipefail
claude agents --json > fleet/sessions.json
gh pr list --search "head:lint-" --state all --json number,headRefName,title,state,mergeStateStatus,reviewDecision,statusCheckRollup,url \
  | jq '[.[] | . + {checks: (if any(.statusCheckRollup[]; .conclusion == "FAILURE") then "fail" else "pass" end)} | del(.statusCheckRollup)]' > fleet/prs.json
