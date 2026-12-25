#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
mkdir -p src bench
cat > package.json <<'JSON'
{ "name": "textkit", "private": true, "scripts": { "test": "bun test", "bench": "bun bench/slug.bench.ts" } }
JSON
cat > src/slug.ts <<'TS'
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
TS
cat > src/slug.test.ts <<'TS'
import { expect, test } from "bun:test";
import { slugify } from "./slug";

test("joins words with hyphens", () => {
  expect(slugify("Hello World")).toBe("hello-world");
});

test("trims separators at the ends", () => {
  expect(slugify("  --Hello--  ")).toBe("hello");
});
TS
cat > src/money.ts <<'TS'
export function formatCents(cents: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}
TS
cat > src/money.test.ts <<'TS'
import { expect, test } from "bun:test";
import { formatCents } from "./money";

test("formats dollars", () => {
  expect(formatCents(123456)).toBe("$1,234.56");
});
TS
cat > src/words.ts <<'TS'
export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

export function truncateWords(text: string, max: number): string {
  const words = text.split(/\s+/).filter(Boolean);
  return words.length <= max ? words.join(" ") : `${words.slice(0, max).join(" ")}…`;
}
TS
cat > src/words.test.ts <<'TS'
import { expect, test } from "bun:test";
import { countWords, truncateWords } from "./words";

test("counts words across whitespace", () => {
  expect(countWords(" a  b\tc\n")).toBe(3);
});

test("truncates with an ellipsis", () => {
  expect(truncateWords("one two three four", 2)).toBe("one two…");
});
TS
cat > bench/slug.bench.ts <<'TS'
import { slugify } from "../src/slug";

const input = "The Quick Brown Fox Jumps Over the Lazy Dog ".repeat(50);
const start = performance.now();
for (let i = 0; i < 20_000; i++) slugify(input);
console.log(`slugify: ${((performance.now() - start) / 20_000).toFixed(4)} ms/op`);
TS
cat > README.md <<'MD'
# textkit

Small text helpers. `slugify` runs on every page render, so `bun run bench` tracks its speed.
MD
git add -A && git -c user.email=eval@example.com -c user.name=eval commit -qm init
