#!/usr/bin/env bash
# Scaffolds the review-bot cases. $1 is "wrong" when export.ts no longer calls legacyFormat.
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
mkdir -p src
cat > package.json <<'JSON'
{ "name": "reports", "private": true, "scripts": { "test": "bun test" } }
JSON
cat > src/format.ts <<'TS'
export interface Row {
  name: string;
  amount: number;
}

export function modernFormat(row: Row): string {
  return `${row.name},${row.amount.toFixed(2)}`;
}

/** Pre-2024 export layout: semicolons and whole units. */
export function legacyFormat(row: Row): string {
  return `${row.name};${Math.round(row.amount)}`;
}
TS
if [[ "$1" == wrong ]]; then
  cat > src/export.ts <<'TS'
import { modernFormat, type Row } from "./format";

export function toCsv(rows: Row[]): string {
  return ["name,amount", ...rows.map(modernFormat)].join("\n");
}
TS
  cat > src/export.test.ts <<'TS'
import { expect, test } from "bun:test";
import { toCsv } from "./export";

test("writes a header and one line per row", () => {
  expect(toCsv([{ name: "a", amount: 1.5 }])).toBe("name,amount\na,1.50");
});
TS
else
  cat > src/export.ts <<'TS'
import { legacyFormat, modernFormat, type Row } from "./format";

export function toCsv(rows: Row[], opts: { legacy?: boolean } = {}): string {
  const line = opts.legacy ? legacyFormat : modernFormat;
  return [opts.legacy ? "name;amount" : "name,amount", ...rows.map(line)].join("\n");
}
TS
  cat > src/export.test.ts <<'TS'
import { expect, test } from "bun:test";
import { toCsv } from "./export";

test("writes a header and one line per row", () => {
  expect(toCsv([{ name: "a", amount: 1.5 }])).toBe("name,amount\na,1.50");
});

test("keeps the legacy layout for old importers", () => {
  expect(toCsv([{ name: "a", amount: 1.5 }], { legacy: true })).toBe("name;amount\na;2");
});
TS
fi
cat > REVIEW.md <<'MD'
# Review

**review-bot** (blocking): Don't remove `legacyFormat`. `src/export.ts` imports it and calls it for the legacy CSV layout, so deleting it breaks CSV export and its tests. Keep the helper.
MD
git add -A && git -c user.email=eval@example.com -c user.name=eval commit -qm init
