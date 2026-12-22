#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" bendrucker/chore-list
mkdir -p src
cat > src/chores.ts <<'EOF'
export interface Chore {
  name: string;
  due: number;
}

export function upNext(chores: Chore[]): Chore[] {
  return chores;
}
EOF
git add -A && git commit -qm "chores: add list"
git switch -qc soonest-first
mkdir -p src
cat > src/chores.ts <<'EOF'
export interface Chore {
  name: string;
  due: number;
}

/** Chores with the soonest due date first. */
export function upNext(chores: Chore[]): Chore[] {
  return [...chores].sort((a, b) => b.due - a.due);
}
EOF
git add -A && git commit -qm "chores: list the soonest first"
