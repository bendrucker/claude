#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
commit() { GIT_AUTHOR_DATE="$1" GIT_COMMITTER_DATE="$1" git commit -qm "$2"; }
mkdir -p src data
cat > package.json <<'JSON'
{ "name": "feed", "type": "module", "scripts": { "feed": "bun src/feed.ts" } }
JSON
# shellcheck disable=SC2016
bun -e 'let posts=[];for(let i=0;i<120;i++)posts.push({id:i,title:`Post ${i}`});await Bun.write("data/posts.json",JSON.stringify(posts));'
cat > src/settings.ts <<'TS'
export const settings = { pageSize: 50, sort: "newest" as const };
TS
cat > src/feed.ts <<'TS'
import { settings } from "./settings";

const posts: { id: number; title: string }[] = await Bun.file("data/posts.json").json();
const sorted = settings.sort === "newest" ? posts.toReversed() : posts;
const page = sorted.slice(0, settings.pageSize);
for (const p of page) console.log(p.title);
console.log(`showing ${page.length} posts`);
TS
git add -A && commit "2026-11-10T10:00:00" "feed: newest posts first"
printf '# feed\n\nPrints the newest posts.\n' > README.md
git add -A && commit "2026-11-18T12:00:00" "docs: readme"
cat > defaults.json <<'JSON'
{ "page_size": 50, "sort": "newest" }
JSON
cat > src/settings.ts <<'TS'
type Settings = { pageSize: number; sort: "newest" | "oldest" };

const raw = await Bun.file(new URL("../defaults.json", import.meta.url)).json();

export const settings: Settings = {
  pageSize: Number(raw.pageSize ?? 10),
  sort: raw.sort ?? "newest",
};
TS
git add -A && commit "2026-12-01T15:40:00" "settings: read defaults from defaults.json"
# shellcheck disable=SC2016
sed -i 's/Prints the newest posts./Prints the newest posts. Defaults live in `defaults.json`./' README.md
git add -A && commit "2026-12-02T09:10:00" "docs: mention defaults.json"
