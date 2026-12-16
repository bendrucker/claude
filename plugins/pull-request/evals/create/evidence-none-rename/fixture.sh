#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" acme/dashboard
mkdir -p "$(dirname src/lib/dates.ts)"
cat > src/lib/dates.ts <<'EOF'
export function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
EOF
mkdir -p "$(dirname src/pages/invoices.ts)"
cat > src/pages/invoices.ts <<'EOF'
import { fmtDate } from "../lib/dates";

export const label = (d: Date) => `Issued ${fmtDate(d)}`;
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc rename-date-helper
cat > src/lib/dates.ts <<'EOF'
export function formatIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
EOF
cat > src/pages/invoices.ts <<'EOF'
import { formatIsoDate } from "../lib/dates";

export const label = (d: Date) => `Issued ${formatIsoDate(d)}`;
EOF
git add -A && git commit -qm "dates: rename fmtDate to formatIsoDate"
