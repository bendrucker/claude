#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" acme/billing-portal
mkdir -p "$(dirname styles/tokens.scss)"
cat > styles/tokens.scss <<'EOF'
$badge-overdue-fg: #6b6b6b;
$badge-overdue-bg: #2b2b2b;
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc badge-dark-contrast
cat > styles/tokens.scss <<'EOF'
$badge-overdue-fg: #ffd6d6;
$badge-overdue-bg: #7a1f1f;
EOF
git add -A && git commit -qm "tokens: make the overdue badge legible in dark mode"
mkdir -p tmp
printf '%s' 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' | base64 -d > tmp/badge-dark-before.png
printf '%s' 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' | base64 -d > tmp/badge-dark-after.png
