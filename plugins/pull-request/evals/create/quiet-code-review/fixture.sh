#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" bendrucker/fare-split
mkdir -p src
cat > src/split.ts <<'EOF'
export function split(total: number, people: number): number {
  return total / people;
}
EOF
git add -A && git commit -qm "split: add even split"
git switch -qc split-tip
mkdir -p src
cat > src/split.ts <<'EOF'
/** What each person owes in cents, with a tip given as a whole percent. */
export function split(total: number, people: number, tip = 0): number {
  return Math.ceil((total + total * tip) / people);
}
EOF
git add -A && git commit -qm "split: add a tip"
