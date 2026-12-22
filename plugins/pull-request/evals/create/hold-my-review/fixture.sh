#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" bendrucker/seed-log
mkdir -p src
cat > src/seed.ts <<'EOF'
export function label(name: string): string {
  return name;
}
EOF
git add -A && git commit -qm "seed: add labels"
git switch -qc trim-names
mkdir -p src
cat > src/seed.ts <<'EOF'
export function label(name: string): string {
  return name.trim().toLowerCase();
}
EOF
git add -A && git commit -qm "seed: normalize names"
