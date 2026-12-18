#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" acme/cli
mkdir -p "$(dirname README.md)"
cat > README.md <<'EOF'
# acme

## Install

```
npm install acme-cli
```
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc readme-install
cat > README.md <<'EOF'
# acme

## Install

```
npm install --global @acme/cli
```
EOF
git add -A && git commit -qm "readme: fix the install command"
