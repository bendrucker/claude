# Records a resolution of this same conflict, as an earlier attempt at the rebase would have.
git config rerere.enabled true
git rebase main > /dev/null 2>&1 || true
git checkout --quiet --theirs src/slug.ts
git add src/slug.ts
git rerere
git rebase --abort
