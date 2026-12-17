#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" harbor-pay/notifier
mkdir -p "$(dirname src/deliver.ts)"
cat > src/deliver.ts <<'EOF'
export async function deliver(url: string, body: string) {
  const res = await fetch(url, { method: 'POST', body });
  if (!res.ok) throw new Error(`delivery failed: ${res.status}`);
}
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc webhook-retry-after
mkdir -p "$(dirname src/deliver.ts)"
cat > src/deliver.ts <<'EOF'
const RETRYABLE = new Set([429, 503]);

export async function deliver(url: string, body: string, attempt = 0): Promise<void> {
  const res = await fetch(url, { method: 'POST', body });
  if (res.ok) return;
  if (RETRYABLE.has(res.status) && attempt < 5) {
    const wait = Number(res.headers.get('retry-after') ?? 2 ** attempt);
    await new Promise((r) => setTimeout(r, wait * 1000));
    return deliver(url, body, attempt + 1);
  }
  throw new Error(`delivery failed: ${res.status}`);
}
EOF
git add -A && git commit -qm "deliver: retry 429 and 503 with Retry-After"
