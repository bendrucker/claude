#!/usr/bin/env bash
# Appends one JSON line per failed test in each failed run's JUnit artifact to ci/failures.jsonl.
set -euo pipefail
for id in $(jq -r '.[] | select(.conclusion == "failure") | .databaseId' ci/runs.json); do
  dir=$(mktemp -d)
  gh run download "$id" --name junit --dir "$dir"
  bun ci/junit-to-jsonl.ts "$id" "$dir"/*.xml >> ci/failures.jsonl
done
