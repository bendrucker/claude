#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
commit() { GIT_AUTHOR_DATE="$1" GIT_COMMITTER_DATE="$1" git commit -qm "$2"; }
mkdir -p src posts vendor/slugkit
cat > package.json <<'JSON'
{ "name": "blog", "type": "module", "scripts": { "routes": "bun src/routes.ts" } }
JSON
cat > vendor/slugkit/package.json <<'JSON'
{ "name": "slugkit", "version": "1.4.2", "type": "module", "main": "index.ts" }
JSON
cat > vendor/slugkit/index.ts <<'TS'
export type Options = { separator?: string; lower?: boolean };

export function slugify(input: string, { separator = "-", lower = true }: Options = {}): string {
  const base = input.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, separator);
  const trimmed = base.replace(new RegExp(`^${separator}+|${separator}+$`, "g"), "");
  return lower ? trimmed.toLowerCase() : trimmed;
}
TS
cat > vendor/slugkit/CHANGELOG.md <<'MD'
# Changelog

## 1.4.2

- Strip combining marks before slugging.
MD
printf '# Hello World\n' > posts/hello-world.md
printf '# Notes on Bun Workspaces\n' > posts/bun-workspaces.md
printf '# Café Reviews, Part 2\n' > posts/cafe-reviews.md
cat > src/routes.ts <<'TS'
import { readdirSync } from "node:fs";
import { slugify } from "../vendor/slugkit/index.ts";

for (const file of readdirSync("posts").sort()) {
  const title = (await Bun.file(`posts/${file}`).text()).split("\n")[0].replace(/^#\s*/, "");
  console.log(`/posts/${slugify(title)}`);
}
TS
git add -A && commit "2026-11-30T10:00:00" "blog: routes from post titles"
printf '# Shipping a Static Site\n' > posts/static-site.md
git add -A && commit "2026-12-06T16:20:00" "posts: static site write-up"
cat > vendor/slugkit/package.json <<'JSON'
{ "name": "slugkit", "version": "2.0.0", "type": "module", "main": "index.ts" }
JSON
cat > vendor/slugkit/index.ts <<'TS'
export type Options = { separator?: string; lower?: boolean; strict?: boolean };

export function slugify(input: string, { separator = "-", lower = false, strict = true }: Options = {}): string {
  const pattern = strict ? /[^A-Za-z0-9]+/g : /[^\p{L}\p{N}]+/gu;
  const base = input.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(pattern, separator);
  const trimmed = base.replace(new RegExp(`^${separator}+|${separator}+$`, "g"), "");
  return lower ? trimmed.toLowerCase() : trimmed;
}
TS
cat > vendor/slugkit/CHANGELOG.md <<'MD'
# Changelog

## 2.0.0

- Add `strict`, on by default, which keeps only ASCII letters and digits. Pass `strict: false` to keep Unicode letters.
- Preserve the input's case by default. Pass `lower: true` for the 1.x behavior.

## 1.4.2

- Strip combining marks before slugging.
MD
git add -A && commit "2026-12-07T09:45:00" "deps: update vendored packages"
printf '# Year in Review\n' > posts/year-in-review.md
git add -A && commit "2026-12-07T11:05:00" "posts: year in review"
