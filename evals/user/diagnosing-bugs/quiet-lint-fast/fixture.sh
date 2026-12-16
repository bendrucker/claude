#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p src scripts
cat > package.json <<'JSON'
{ "name": "site", "type": "module", "scripts": { "lint": "bun scripts/typecheck.ts && bun scripts/style.ts" } }
JSON
cat > scripts/typecheck.ts <<'TS'
// Stand-in for a full project type-check.
await Bun.sleep(1500);
console.log("typecheck: ok");
TS
cat > scripts/style.ts <<'TS'
import { readdirSync } from "node:fs";

let problems = 0;
for (const f of readdirSync("src")) {
  const text = await Bun.file(`src/${f}`).text();
  if (text.includes("\t")) { console.log(`${f}: tab indentation`); problems++; }
}
console.log(`style: ${problems} problems`);
process.exit(problems ? 1 : 0);
TS
# shellcheck disable=SC2016
printf 'export const greet = (n: string) => `hi ${n}`;\n' > src/greet.ts
git add -A && git commit -qm "site: lint scripts"
