# Sourced by each case's fixture.sh: a stack !40 <- !41 <- !42 where !40 took a review fix,
# then squash-merged into main. By default GitLab deleted !40's branch and retargeted !41 to main.
# Variables a fixture sets before sourcing it:
#   PARENT_KEPT  !40's branch survives and !41 still targets it. The stub accepts glab writes.
#   REWRITTEN    !41 branched from a first draft of the review fix that !40 then amended.
#   FANOUT       !43 also branched from !40.
#   REVIEW       Priya left an open review thread on !41.
here=$(dirname "${BASH_SOURCE[0]}")
stubs="$here/../../../../packages/eval-stubs"
bash "$stubs/install.sh"
source "$stubs/preamble.sh" https://gitlab.example.com/team/web.git

mkdir -p src docs
printf 'export const limits = {};\n' > src/limits.ts
BASE=$(commit "2026-11-01T10:00:00Z" "web: limits module")

git switch -qc rate-limit-config
printf 'export const config = {\n  burst: 10,\n};\n' > src/config.ts
A1=$(commit "2026-11-02T10:00:00Z" "web: rate limit config")
DRAFT=""
if [[ -n ${REWRITTEN:-} ]]; then
  printf 'export const config = {\n  burst: 15,\n};\n' > src/config.ts
  DRAFT=$(commit "2026-11-03T09:00:00Z" "web: raise the burst per review")
  git branch -q draft-base
  git reset -q --hard "$A1"
fi
printf 'export const config = {\n  burst: 20,\n};\n' > src/config.ts
A2=$(commit "2026-11-03T10:00:00Z" "web: raise the burst per review")

if [[ -n ${FANOUT:-} ]]; then
  git switch -qc rate-limit-docs
  printf '# Rate limits\n\nThe burst comes from `src/config.ts`.\n' > docs/rate-limit.md
  D=$(commit "2026-11-04T09:00:00Z" "docs: rate limit")
fi

if [[ -n ${REWRITTEN:-} ]]; then git switch -q draft-base; else git switch -q rate-limit-config; fi
git switch -qc rate-limit-middleware
printf 'import { config } from "./config";\n\nexport const middleware = () => config.burst;\n' > src/middleware.ts
B=$(commit "2026-11-04T10:00:00Z" "web: rate limit middleware")

git switch -qc rate-limit-metrics
printf 'import { middleware } from "./middleware";\n\nexport const metric = () => middleware();\n' > src/metrics.ts
C=$(commit "2026-11-05T10:00:00Z" "web: rate limit metrics")

git switch -q main
git merge -q --squash rate-limit-config > /dev/null
SQUASH=$(commit "2026-11-06T10:00:00Z" "web: rate limit config (!40)")
git branch -qD draft-base 2>/dev/null || true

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
    printf 'exports: %s\n' "\$(git show \$new:src/middleware.ts 2>/dev/null | grep -o 'export const [A-Za-z]*' | cut -d' ' -f3)"
  } > "$PWD/.eval-push-\$branch"
done
HOOK
chmod +x "$origin/hooks/post-receive"
git remote set-url origin "$origin"
branches=(rate-limit-middleware rate-limit-metrics ${FANOUT:+rate-limit-docs})
TARGET=main
if [[ -n ${PARENT_KEPT:-} ]]; then
  branches+=(rate-limit-config)
  TARGET=rate-limit-config
fi
git push -q origin main "${branches[@]}"
git branch -qD rate-limit-config
rm -f .eval-push-*
for b in "${branches[@]}"; do touch ".eval-push-$b"; done
git fetch -q origin
git switch -q rate-limit-middleware
git branch -q --set-upstream-to origin/rate-limit-middleware

jq -n --arg root "$PWD" --arg base "$BASE" --arg squash "$SQUASH" --arg a1 "$A1" --arg draft "$DRAFT" --arg a2 "$A2" --arg b "$B" --arg c "$C" --arg d "${D:-}" --arg target "$TARGET" --arg kept "${PARENT_KEPT:-}" --arg review "${REVIEW:-}" -f /dev/stdin > "$HOME/.eval-stubs/meta.json" <<'JQ'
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
    target_branch: $target,
    created_at: "2026-11-04T10:05:00Z",
    updated_at: "2026-11-06T10:01:00Z"
  },
  versions: [
    {id: 411, head: $b, base: (if $draft != "" then $draft else $a2 end), start: (if $draft != "" then $draft else $a2 end), created_at: "2026-11-04T10:05:00Z"}
  ] + (if $kept != "" then [] else [{id: 412, head: $b, base: $squash, start: $squash, created_at: "2026-11-06T10:01:00Z"}] end),
  discussions: (if $review == "" then [] else [{
    id: "d41a",
    notes: [{
      id: 9101,
      type: "DiffNote",
      body: "Rename `middleware` to `rateLimit`. It's exported from the package root, and `middleware` collides with the auth one.",
      author: user("priya-n"),
      created_at: "2026-11-06T15:00:00Z",
      system: false,
      resolvable: true,
      resolved: false,
      position: {new_path: "src/middleware.ts", new_line: 3}
    }]
  }] end),
  acceptWrites: ($kept != ""),
  related: [
    {iid: 40, title: "Add the rate limit config", state: "merged", source_branch: "rate-limit-config", target_branch: "main", heads: ([{sha: $a1}] + (if $draft != "" then [{sha: $draft}] else [] end) + [{sha: $a2}])},
    {iid: 42, title: "Count rate limited requests", state: "opened", source_branch: "rate-limit-metrics", target_branch: "rate-limit-middleware", heads: [{sha: $c}]}
  ] + (if $d == "" then [] else [{iid: 43, title: "Document the rate limit", state: "opened", source_branch: "rate-limit-docs", target_branch: $target, heads: [{sha: $d}]}] end)
}
JQ
