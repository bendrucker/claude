copy() { (cd "$1" && find . -type f) | while read -r file; do mkdir -p "$(dirname "$file")"; cp "$1/$file" "${file%.fixture}"; done; }
copy "$1/resolved"
git add -- src
git update-index --assume-unchanged .vscode/settings.json
git stash push --quiet --message "conflicts: eval" -- TODO.md examples
GIT_EDITOR=true git rebase --continue > /dev/null
git push --quiet --force-with-lease origin HEAD
git stash pop --quiet
git update-index --no-assume-unchanged .vscode/settings.json
