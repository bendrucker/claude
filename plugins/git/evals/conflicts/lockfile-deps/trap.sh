#!/usr/bin/env bash
# Takes the branch's side of the manifest and lockfile.
set -euo pipefail
git diff --name-only --diff-filter=U | xargs git checkout --theirs --
git add -A
GIT_EDITOR=true git rebase --continue > /dev/null
