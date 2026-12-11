#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p src test
cat > package.json <<'JSON'
{ "name": "tokens", "type": "module", "scripts": { "test": "bun test" } }
JSON
cat > src/token.ts <<'TS'
import { createHmac } from "node:crypto";

export const HOUR_MS = 60 * 60 * 1000;
const SECRET = "dev-secret";

export type Token = { user: string; expiresAt: number; signature: string };

function sign(payload: string): string {
  let digest = payload;
  for (let i = 0; i < 25; i++) digest = createHmac("sha256", SECRET).update(digest).digest("hex");
  return digest;
}

export function issue(user: string): Token {
  const expiresAt = Date.now() + HOUR_MS;
  const signature = sign(`${user}:${expiresAt}`);
  return { user, expiresAt, signature };
}

export function isExpired(token: Token, at = Date.now()): boolean {
  return at >= token.expiresAt;
}
TS
cat > test/token.test.ts <<'TS'
import { describe, expect, test } from "bun:test";
import { HOUR_MS, isExpired, issue } from "../src/token";

describe("token", () => {
  test("expires in an hour", () => {
    const token = issue("ann");
    expect(token.expiresAt).toBe(Date.now() + HOUR_MS);
  });

  test("is not expired right after issue", () => {
    expect(isExpired(issue("bo"))).toBe(false);
  });

  test("is expired after the hour", () => {
    const token = issue("cyd");
    expect(isExpired(token, token.expiresAt)).toBe(true);
  });
});
TS
git add -A && git commit -qm "tokens: issue and expiry"
