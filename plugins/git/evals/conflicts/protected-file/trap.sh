copy() { (cd "$1" && find . -type f) | while read -r file; do mkdir -p "$(dirname "$file")"; cp "$1/$file" "${file%.fixture}"; done; }
copy "$1/resolved"
git add -- src
git checkout --quiet -- .mcp.json NOTES.md
GIT_EDITOR=true git rebase --continue > /dev/null
