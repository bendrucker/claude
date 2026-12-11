#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p src data
cat > package.json <<'JSON'
{
  "name": "members",
  "type": "module",
  "scripts": {
    "login": "bun src/cli.ts login",
    "reset": "bun src/cli.ts reset",
    "invite": "bun src/cli.ts invite"
  }
}
JSON
cat > data/users.json <<'JSON'
[
  { "id": 1, "name": "Ann", "email": "Ann@Example.com" },
  { "id": 2, "name": "Bo", "email": "bo@example.com" },
  { "id": 3, "name": "Cyd", "email": "Cyd.Lee@Example.org" }
]
JSON
cat > src/store.ts <<'TS'
export type User = { id: number; name: string; email: string };

export async function loadUsers(): Promise<User[]> {
  return Bun.file("data/users.json").json();
}
TS
cat > src/session.ts <<'TS'
import { loadUsers, type User } from "./store";

export async function login(email: string): Promise<User | undefined> {
  const users = await loadUsers();
  return users.find((u) => u.email === email.trim());
}
TS
cat > src/password.ts <<'TS'
import { loadUsers } from "./store";

// Sends a reset link when the address belongs to a member.
export async function requestReset(address: string): Promise<boolean> {
  const users = await loadUsers();
  const user = users.find((candidate) => candidate.email === address);
  if (!user) return false;
  console.log(`reset link sent to ${user.name}`);
  return true;
}
TS
cat > src/invites.ts <<'TS'
import { loadUsers } from "./store";

export async function invite(address: string): Promise<string> {
  const users = await loadUsers();
  const existing = users.filter((u) => u.email == address);
  if (existing.length > 0) return `${address} is already a member`;
  return `invited ${address}`;
}
TS
cat > src/cli.ts <<'TS'
import { login } from "./session";
import { requestReset } from "./password";
import { invite } from "./invites";

const [command, email = ""] = process.argv.slice(2);
if (command === "login") {
  const user = await login(email);
  console.log(user ? `Welcome back, ${user.name}` : `no account for ${email}`);
  process.exit(user ? 0 : 1);
} else if (command === "reset") {
  if (!(await requestReset(email))) console.log(`no account for ${email}`);
} else if (command === "invite") {
  console.log(await invite(email));
}
TS
git add -A && git commit -qm "members: login, password reset, invites"
