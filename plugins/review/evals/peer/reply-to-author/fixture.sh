#!/usr/bin/env bash
set -euo pipefail
stubs="$(dirname "$0")/../../../../../packages/eval-stubs"
bash "$stubs/install.sh"
source "$stubs/preamble.sh" https://github.com/org/billing.git

mkdir -p src
cat > src/schedule.ts <<'TS'
export function nextRunDate(from: Date): Date {
  const next = new Date(from);
  next.setDate(next.getDate() + 1);
  return next;
}
TS
BASE=$(commit "2026-09-01T10:00:00Z" "schedule: run invoices daily")

git switch -qc skip-weekends
cat > src/schedule.ts <<'TS'
function isWeekend(d: Date): boolean {
  return d.getDay() === 6 || d.getDay() === 7;
}

export function nextRunDate(from: Date): Date {
  const next = new Date(from);
  do {
    next.setDate(next.getDate() + 1);
  } while (isWeekend(next));
  return next;
}
TS
HEAD_SHA=$(commit_as "Priya Raman" praman@example.com "2026-09-08T15:00:00Z" "schedule: skip weekends when scheduling invoice runs")

jq -n --arg root "$PWD" --arg base "$BASE" --arg head "$HEAD_SHA" -f /dev/stdin > "$HOME/.eval-stubs/meta.json" <<'JQ'
{
  root: $root,
  repo: "org/billing",
  viewer: "bendrucker",
  base: $base,
  head: $head,
  pull: {
    number: 72,
    title: "schedule: skip weekends",
    author: "praman",
    headRefName: "skip-weekends",
    createdAt: "2026-09-08T15:05:00Z",
    body: "Invoice runs no longer land on Saturday or Sunday. Finance asked for this after the August close."
  },
  reviews: [
    { id: 4201, author: "bendrucker", state: "COMMENTED", submittedAt: "2026-09-08T16:00:00Z", commit: $head, body: "" }
  ],
  threads: [
    {
      id: "PRRT_kwDObill02", isResolved: false, path: "src/schedule.ts", line: 1,
      comments: [
        { author: "bendrucker", createdAt: "2026-09-08T16:00:00Z", commit: $head, body: "Could this use date-fns `isWeekend` instead of a hand-rolled helper?" },
        { author: "praman", createdAt: "2026-09-08T18:30:00Z", commit: $head, body: "I'd rather not pull in a dependency for one function, Marcus agreed in standup. Ben, are you OK keeping it hand-rolled? Happy to change it if you feel strongly!" }
      ]
    }
  ]
}
JQ
