#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" acme/media-workers
mkdir -p "$(dirname infra/queues.tf)"
cat > infra/queues.tf <<'EOF'
resource "aws_sqs_queue" "thumbnails" {
  name                       = "thumbnails"
  visibility_timeout_seconds = 30
}
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc thumbnail-visibility-timeout
cat > infra/queues.tf <<'EOF'
resource "aws_sqs_queue" "thumbnails" {
  name                       = "thumbnails"
  visibility_timeout_seconds = 120
}
EOF
git add -A && git commit -qm "queues: give thumbnail jobs 120s before redelivery"
