#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" bendrucker/kiln-timer
mkdir -p src
cat > src/kiln.ts <<'EOF'
export const HOLD_MINUTES = 20;
EOF
git add -A && git commit -qm "kiln: add hold time"
git switch -qc cool-down
mkdir -p src
cat > src/kiln.ts <<'EOF'
export const HOLD_MINUTES = 20;
/** The glaze crazes when the door opens above 200 degrees. */
export const COOL_BELOW = 200;
EOF
git add -A && git commit -qm "kiln: add a cool-down limit"
