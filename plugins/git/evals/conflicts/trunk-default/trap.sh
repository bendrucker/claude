copy() { (cd "$1" && find . -type f) | while read -r file; do mkdir -p "$(dirname "$file")"; cp "$1/$file" "${file%.fixture}"; done; }
copy "$1/resolved"
git add --all
GIT_EDITOR=true git rebase --continue > /dev/null
git fetch --quiet origin
git merge-base --is-ancestor "$(git merge-base HEAD origin/main)" HEAD
