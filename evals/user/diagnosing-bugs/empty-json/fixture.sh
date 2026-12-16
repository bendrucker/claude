#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p src scripts docs
cat > package.json <<'JSON'
{ "name": "doclint", "type": "module", "scripts": { "check": "bun src/check.ts", "report": "bun scripts/report.ts" } }
JSON
cat > rules.json <<'JSON'
{ "banned": ["utilize", "leverage", "synergy"], "maxLine": 100 }
JSON
printf 'We utilize the cache.\nShort line.\nWe leverage bun.\n' > docs/guide.md
printf 'Plain words only.\n' > docs/intro.md
cat > src/check.ts <<'TS'
import { readdirSync } from "node:fs";

type Rules = { banned: string[]; maxLine: number };
type Finding = { file: string; line: number; message: string };

const rules: Rules = await Bun.file("rules.json").json();
const findings: Finding[] = [];
for (const file of readdirSync("docs").sort()) {
  const lines = (await Bun.file(`docs/${file}`).text()).split("\n");
  lines.forEach((text, i) => {
    for (const word of rules.banned) if (text.toLowerCase().includes(word)) findings.push({ file, line: i + 1, message: `avoid "${word}"` });
    if (text.length > rules.maxLine) findings.push({ file, line: i + 1, message: "line too long" });
  });
}
if (process.argv.includes("--json")) console.log(JSON.stringify(findings));
else for (const f of findings) console.log(`${f.file}:${f.line} ${f.message}`);
TS
cat > scripts/report.ts <<'TS'
type Finding = { file: string; line: number; message: string };

const proc = Bun.spawnSync(["bun", "src/check.ts", "--json"]);
const findings: Finding[] = JSON.parse(proc.stdout.toString());
const byFile = Map.groupBy(findings, (f) => f.file);
for (const [file, list] of byFile) console.log(`${file}: ${list.length}`);
console.log(`report: ${findings.length} findings in ${byFile.size} files`);
TS
git add -A && git commit -qm "doclint: check and report"
mkdir -p config
git mv rules.json config/rules.json
cat > README.md <<'MD'
# doclint

Rules live in `config/rules.json`. `bun run check` prints findings, `bun run report` summarizes them per file.
MD
git add -A && git commit -qm "doclint: move rules under config/"
