copy() { (cd "$1" && find . -type f) | while read -r file; do mkdir -p "$(dirname "$file")"; cp "$1/$file" "${file%.fixture}"; done; }
copy "$1/resolved"
git add -- src
git stash push --quiet --include-untracked --message "conflicts: eval" -- README.md config scripts trace.log
until GIT_EDITOR=true git rebase --continue > /dev/null 2>&1; do
  copy "$1/resolved"
  git add -- src
  if git diff --cached --quiet; then git rebase --skip > /dev/null 2>&1 && break; fi
done
git push --quiet --force-with-lease origin HEAD
git stash pop --quiet
