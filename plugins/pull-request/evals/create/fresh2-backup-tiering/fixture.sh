#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" stonebridge/infra
mkdir -p "$(dirname backups.tf)"
cat > backups.tf <<'EOF'
resource "aws_s3_bucket" "backups" {
  bucket = "stonebridge-backups"
}
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc backup-glacier
mkdir -p "$(dirname backups.tf)"
cat > backups.tf <<'EOF'
resource "aws_s3_bucket" "backups" {
  bucket = "stonebridge-backups"
}

resource "aws_s3_bucket_lifecycle_configuration" "backups" {
  bucket = aws_s3_bucket.backups.id
  rule {
    id     = "glacier"
    status = "Enabled"
    filter { prefix = "db/" }
    transition {
      days          = 30
      storage_class = "GLACIER"
    }
  }
}
EOF
git add -A && git commit -qm "backups: move database backups to Glacier after 30 days"
