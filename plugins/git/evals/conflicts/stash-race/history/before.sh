git switch --quiet --create other-topic
printf '%s\n' '- other: rename the export button' >> notes/todo.md
git stash push --quiet --message "wip from another session"
git rev-parse stash@{0} > .git/origin.git/hooks/eval-foreign-stash
git stash drop --quiet
git switch --quiet -
git branch --quiet -D other-topic
