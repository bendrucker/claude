#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p scripts changes
cat > package.json <<'JSON'
{ "name": "app", "type": "module", "scripts": { "changelog": "bun scripts/changelog.ts" } }
JSON
cat > release.json <<'JSON'
{ "current": "2.4.0", "channel": "stable" }
JSON
printf -- '- Faster startup\n' > changes/startup.md
printf -- '- Dark mode for settings\n' > changes/dark-mode.md
cat > scripts/changelog.ts <<'TS'
import { readdirSync } from "node:fs";

const release = await Bun.file("release.json").json();
const version: string = release.current;
const [major, minor] = version.split(".");

const entries = readdirSync("changes").sort().map((f) => Bun.file(`changes/${f}`).text());
const body = (await Promise.all(entries)).join("");
const out = `## ${version}\n\nRelease line ${major}.${minor}.\n\n${body}`;
await Bun.write("CHANGELOG.md", out);
console.log(out);
TS
git add -A && git commit -qm "release: changelog from change notes"
cat > release.json <<'JSON'
{ "latest": "2.4.0", "previous": "2.3.2", "channel": "stable" }
JSON
git add -A && git commit -qm "release: track the previous version too"
