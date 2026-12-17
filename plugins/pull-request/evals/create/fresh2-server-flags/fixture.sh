#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" kitewire/app
mkdir -p "$(dirname server/flags.ts)"
cat > server/flags.ts <<'EOF'
export const flags = {};
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc server-flags
mkdir -p "$(dirname server/flags.ts)"
cat > server/flags.ts <<'EOF'
import { fetchFlags } from './flag-service';

let cache: { at: number; flags: Record<string, boolean> } | null = null;

export async function flags() {
  if (!cache || Date.now() - cache.at > 60_000) {
    cache = { at: Date.now(), flags: await fetchFlags() };
  }
  return cache.flags;
}
EOF
git add -A && git commit -qm "flags: evaluate feature flags on the server"
