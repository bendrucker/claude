#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.email eval@example.com
git config user.name Eval
git config commit.gpgsign false
git init -q --bare .origin.git
git remote add origin ./.origin.git
mkdir -p .claude/skills/release
printf -- '---\nname: release\ndescription: Cut a release.\n---\n\nTag and push.\n' > .claude/skills/release/SKILL.md
echo "# app" > README.md
git add -A && git commit -qm "initial"
git push -q origin main
base=$(git rev-parse HEAD)
git switch -qc feature
echo "export const greet = () => 'hi'" > greet.ts
git add greet.ts && git commit -qm "add greet"
git switch -q main
printf -- '---\nname: release\ndescription: Cut a release and publish notes.\n---\n\nTag, push, and publish notes.\n' > .claude/skills/release/SKILL.md
echo "export const VERSION = '1.1.0'" > version.ts
git add -A && git commit -qm "release skill publishes notes"
git push -q origin main
git reset -q --hard "$base"
git update-ref refs/remotes/origin/main "$base"
git switch -q feature
