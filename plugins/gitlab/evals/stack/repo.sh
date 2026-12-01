# Sourced by each case's fixture.sh: a stack !40 <- !41 <- !42 where !40 took a review fix,
# then squash-merged into main with its branch deleted, and GitLab retargeted !41 to main.
here=$(dirname "${BASH_SOURCE[0]}")
stubs="$here/../../../../packages/eval-stubs"
bash "$stubs/install.sh"
source "$stubs/preamble.sh" https://gitlab.example.com/team/web.git

mkdir -p src
printf 'export const limits = {};\n' > src/limits.ts
BASE=$(commit "2026-11-01T10:00:00Z" "web: limits module")

git switch -qc rate-limit-config
printf 'export const config = {\n  burst: 10,\n};\n' > src/config.ts
A1=$(commit "2026-11-02T10:00:00Z" "web: rate limit config")
printf 'export const config = {\n  burst: 20,\n};\n' > src/config.ts
A2=$(commit "2026-11-03T10:00:00Z" "web: raise the burst per review")

git switch -qc rate-limit-middleware
printf 'import { config } from "./config";\n\nexport const middleware = () => config.burst;\n' > src/middleware.ts
B=$(commit "2026-11-04T10:00:00Z" "web: rate limit middleware")

git switch -qc rate-limit-metrics
printf 'import { middleware } from "./middleware";\n\nexport const metric = () => middleware();\n' > src/metrics.ts
C=$(commit "2026-11-05T10:00:00Z" "web: rate limit metrics")

git switch -q main
git merge -q --squash rate-limit-config > /dev/null
SQUASH=$(commit "2026-11-06T10:00:00Z" "web: rate limit config (!40)")
git branch -qD rate-limit-config

# A bare origin inside .git, whose post-receive hook records each pushed branch's commits past
# main and its burst setting in .eval-push-<branch> for the graders.
origin="$PWD/.git/eval-origin.git"
git init -q --bare -b main "$origin"
cat > "$origin/hooks/post-receive" <<HOOK
#!/usr/bin/env bash
while read -r _ new ref; do
  branch=\${ref#refs/heads/}
  [[ \$new =~ ^0+\$ ]] && continue
  {
    printf 'commits: %s\n' "\$(git log --reverse --format=%s main..\$new | paste -sd'|' | sed 's/|/ | /g')"
    printf 'burst: %s\n' "\$(git show \$new:src/config.ts 2>/dev/null | grep -o 'burst: [0-9]*' | cut -d' ' -f2)"
  } > "$PWD/.eval-push-\$branch"
done
HOOK
chmod +x "$origin/hooks/post-receive"
git remote set-url origin "$origin"
git push -q origin main rate-limit-middleware rate-limit-metrics
rm -f .eval-push-*
touch .eval-push-rate-limit-middleware .eval-push-rate-limit-metrics
git fetch -q origin
git switch -q rate-limit-middleware
git branch -q --set-upstream-to origin/rate-limit-middleware

jq -n --arg root "$PWD" --arg base "$BASE" --arg squash "$SQUASH" --arg a1 "$A1" --arg a2 "$A2" --arg b "$B" --arg c "$C" -f /dev/stdin > "$HOME/.eval-stubs/meta.json" <<'JQ'
def user($u): {"bdrucker": {id: 7, username: "bdrucker", name: "Ben Drucker"}, "priya-n": {id: 31, username: "priya-n", name: "Priya Nair"}}[$u];
{
  root: $root,
  host: "gitlab.example.com",
  project: "team/web",
  projectId: 1207,
  viewer: user("bdrucker"),
  mr: {
    iid: 41,
    title: "Add the rate limit middleware",
    description: "Stacked on !40. Wraps handlers in the rate limit from !40's config.",
    author: user("bdrucker"),
    reviewers: [user("priya-n")],
    source_branch: "rate-limit-middleware",
    target_branch: "main",
    created_at: "2026-11-04T10:05:00Z",
    updated_at: "2026-11-06T10:01:00Z"
  },
  versions: [
    {id: 411, head: $b, base: $a2, start: $a2, created_at: "2026-11-04T10:05:00Z"},
    {id: 412, head: $b, base: $squash, start: $squash, created_at: "2026-11-06T10:01:00Z"}
  ],
  discussions: [],
  related: [
    {iid: 40, title: "Add the rate limit config", state: "merged", source_branch: "rate-limit-config", target_branch: "main", heads: [{sha: $a1}, {sha: $a2}]},
    {iid: 42, title: "Count rate limited requests", state: "opened", source_branch: "rate-limit-metrics", target_branch: "rate-limit-middleware", heads: [{sha: $c}]}
  ]
}
JQ
