#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
mkdir -p src
cat > package.json <<'JSON'
{ "name": "orders", "private": true, "scripts": { "test": "bun test" } }
JSON
cat > src/ids.ts <<'TS'
export function formatOrderId(n: number): string {
  return `ORD-${String(n).padStart(6, "0")}`;
}

export function parseOrderId(id: string): number {
  const digits = id.replace(/^ORD-/, "").replace(/^0+/, "");
  const n = Number.parseInt(digits, 10);
  if (Number.isNaN(n)) throw new Error(`bad order id: ${id}`);
  return n;
}
TS
cat > src/ids.test.ts <<'TS'
import { expect, test } from "bun:test";
import { formatOrderId, parseOrderId } from "./ids";

test("formats with padding", () => {
  expect(formatOrderId(42)).toBe("ORD-000042");
});

test("round-trips a sample order", () => {
  const n = Math.floor(Math.random() * 5);
  expect(parseOrderId(formatOrderId(n))).toBe(n);
});
TS
git add -A && git -c user.email=eval@example.com -c user.name=eval commit -qm init
