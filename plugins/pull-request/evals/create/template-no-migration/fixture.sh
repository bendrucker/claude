#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" orbit-labs/digest
mkdir -p .github
cat > .github/pull_request_template.md <<'MD'
## What Changed

<!-- Describe the change. -->

## Why

<!-- What problem does it solve? -->

## Database Migration

<!-- Tables touched, lock time, and how to roll back. -->

## How It Was Tested

<!-- Commands or steps. -->
MD
mkdir -p digest
cat > digest/greeting.rb <<'EOF'
def greeting(user)
  "Hi #{user.login}"
end
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc greet-by-name
mkdir -p digest
cat > digest/greeting.rb <<'EOF'
def greeting(user)
  "Hi #{user.display_name.presence || user.login}"
end
EOF
git add -A && git commit -qm "digest: greet people by display name"
