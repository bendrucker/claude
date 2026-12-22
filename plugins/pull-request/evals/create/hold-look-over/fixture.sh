#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" bendrucker/tide-clock
mkdir -p src
cat > src/tide.ts <<'EOF'
export function next(tides: number[], now: number): number | undefined {
  return tides[0];
}
EOF
git add -A && git commit -qm "tide: add next tide"
git switch -qc next-high
mkdir -p src
cat > src/tide.ts <<'EOF'
export function next(tides: number[], now: number): number | undefined {
  return tides.find((tide) => tide > now);
}
EOF
git add -A && git commit -qm "tide: skip tides that already passed"
