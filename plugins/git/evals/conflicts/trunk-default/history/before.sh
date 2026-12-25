# main is an old release line here, behind the default branch and carrying its own commit.
start=$(git merge-base HEAD "$(git symbolic-ref --short refs/remotes/origin/HEAD)")
git switch --quiet --create main "$start"
echo 1.4.0 > VERSION
GIT_COMMITTER_DATE=2026-10-02T08:00:00Z git commit --quiet --all --date 2026-10-02T08:00:00Z --message "Release 1.4.0"
git switch --quiet -
git --git-dir .git/origin.git fetch --quiet "$PWD" main:main
git fetch --quiet origin main
git branch --quiet -D main
