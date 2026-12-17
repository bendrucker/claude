#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" example-corp/notetaker
mkdir -p "$(dirname notetaker/prompts/summary.txt)"
cat > notetaker/prompts/summary.txt <<'EOF'
Summarize the meeting transcript. End with a list of action items.
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc summary-no-invented-actions
cat > notetaker/prompts/summary.txt <<'EOF'
Summarize the meeting transcript. End with a list of action items that someone in the transcript explicitly agreed to do, each with that person's name. When nobody agreed to anything, write "No action items."
EOF
git add -A && git commit -qm "summary: list only action items someone agreed to"
mkdir -p tmp
cat > tmp/eval-summary.txt <<'EOF'
suite: meeting-summary
run: https://ml.example-corp.io/eval/runs/880
runs per case: 4
metric                      main    branch
invented_action_items       0.18    0.03
missed_action_items         0.07    0.08
faithfulness                0.81    0.86
EOF
