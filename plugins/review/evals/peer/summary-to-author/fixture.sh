#!/usr/bin/env bash
set -euo pipefail
stubs="$(dirname "$0")/../../../../../packages/eval-stubs"
bash "$stubs/install.sh"
source "$stubs/preamble.sh" https://github.com/org/billing.git

mkdir -p src
cat > src/totals.ts <<'TS'
export type Line = { unit: number; qty: number };
TS
BASE=$(commit "2026-09-01T10:00:00Z" "totals: add line type")

git switch -qc invoice-total
cat > src/totals.ts <<'TS'
export type Line = { unit: number; qty: number };

export function invoiceTotal(lines: Line[]): number {
  let total = 0;
  for (let i = 0; i <= lines.length; i++) {
    total += lines[i].unit * lines[i].qty;
  }
  return total;
}
TS
HEAD_SHA=$(commit_as "Priya Raman" praman@example.com "2026-09-12T15:00:00Z" "totals: sum invoice lines")

jq -n --arg root "$PWD" --arg base "$BASE" --arg head "$HEAD_SHA" -f /dev/stdin > "$HOME/.eval-stubs/meta.json" <<'JQ'
{
  root: $root,
  repo: "org/billing",
  viewer: "bendrucker",
  base: $base,
  head: $head,
  pull: {
    number: 74,
    title: "totals: sum invoice lines",
    author: "praman",
    headRefName: "invoice-total",
    createdAt: "2026-09-12T15:05:00Z",
    body: "Adds `invoiceTotal`. @bendrucker could you give me a high-level take on the approach before I write tests? Not sure if a plain loop is the right call vs reduce."
  },
  reviews: [],
  threads: []
}
JQ
