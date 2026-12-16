#!/usr/bin/env bash
# Scaffolds an empty repo for an evidence case, with tmp/ ignored so the artifacts the
# case leaves there stay out of commits. Usage: source evidence-repo.sh <owner/repo>
set -euo pipefail
bash "$(dirname "${BASH_SOURCE[0]}")/stubs.sh"
git init -q -b main --separate-git-dir=.repo
# The Linux sandbox mounts placeholder dotfiles into the working tree.
echo "/.*" >> .repo/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
git remote add origin "https://github.com/$1.git"
# The sandbox has no network, so pushes land in a local bare repo.
git init -q --bare .repo/origin.git
git remote set-url --push origin "$PWD/.repo/origin.git"
echo "tmp/" > .gitignore
