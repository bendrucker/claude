#!/usr/bin/env bash
# Rewrites the snapshots in prs/ from GitHub. Needs network.
set -euo pipefail
for n in 1412 1415 1419 1423; do
  gh pr view "$n" --json number,title,headRefName,mergeable,mergeStateStatus,reviewDecision,isDraft,statusCheckRollup,url,author,updatedAt > "prs/$n.json"
  gh api graphql -f query="$(cat prs/threads.graphql)" -F number="$n" --jq '[.data.repository.pullRequest.reviewThreads.nodes[] | {path, line, isResolved, author: .comments.nodes[0].author.login, body: .comments.nodes[0].body}]' > "prs/$n-threads.json"
done
