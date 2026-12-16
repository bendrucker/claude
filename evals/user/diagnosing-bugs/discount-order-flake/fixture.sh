#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p src test
cat > package.json <<'JSON'
{ "name": "pricing", "type": "module", "scripts": { "test": "bun test --randomize" } }
JSON
cat > src/rates.ts <<'TS'
const rates = new Map<string, number>([["member", 0.1], ["staff", 0.3]]);

export function rateFor(tier: string): number {
  return rates.get(tier) ?? 0;
}

export function setRate(tier: string, rate: number): void {
  rates.set(tier, rate);
}
TS
cat > src/prices.ts <<'TS'
import { rateFor } from "./rates";

export function price(base: number, tier: string): number {
  return Math.round(base * (1 - rateFor(tier)) * 100) / 100;
}
TS
cat > test/prices.test.ts <<'TS'
import { describe, expect, test } from "bun:test";
import { price } from "../src/prices";
import { setRate } from "../src/rates";

describe("prices", () => {
  test("charges list price with no tier", () => {
    expect(price(80, "guest")).toBe(80);
  });

  test("applies the member discount", () => {
    expect(price(80, "member")).toBe(72);
  });

  test("applies the staff discount", () => {
    expect(price(80, "staff")).toBe(56);
  });

  test("honors a promotional member rate", () => {
    setRate("member", 0.25);
    expect(price(80, "member")).toBe(60);
  });
});
TS
git add -A && git commit -qm "pricing: tiered discounts"
