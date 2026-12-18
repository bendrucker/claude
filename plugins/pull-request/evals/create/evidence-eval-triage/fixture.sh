#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" acme/helpdesk
mkdir -p "$(dirname prompts/triage.md)"
cat > prompts/triage.md <<'EOF'
Route each support ticket to one queue: billing, outage, or account.
Reply with the queue name only.
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc triage-refunds
cat > prompts/triage.md <<'EOF'
Route each support ticket to one queue: billing, refunds, outage, or account.
A ticket asking for money back goes to refunds, even when it mentions an invoice.
Reply with the queue name only.
EOF
git add -A && git commit -qm "triage: route refund requests to the refunds queue"
mkdir -p tmp
cat > tmp/eval-summary.json <<'EOF'
{
  "suite": "ticket-triage",
  "run": "https://evals.acme.dev/runs/5512",
  "runs_per_case": 3,
  "base": {"overall": 0.84, "refund_routing": 0.62, "outage_routing": 0.97, "billing_routing": 0.93},
  "candidate": {"overall": 0.89, "refund_routing": 0.91, "outage_routing": 0.96, "billing_routing": 0.92}
}
EOF
