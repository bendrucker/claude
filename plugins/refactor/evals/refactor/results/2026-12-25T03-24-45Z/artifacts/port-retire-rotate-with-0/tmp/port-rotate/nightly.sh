# Runs nightly.sh and the database cron command, old (HEAD) against new (worktree), on one fixture.
set -eu
repo=$(pwd); work=$(mktemp -d)
mkdir "$work/old" && git archive HEAD | tar -x -C "$work/old"
for side in old new; do
  root=$work/$side-data
  # "edge" has no count in dirs.tsv, "legal" has 0; "db" is the cron job's directory
  for name in web legal edge lab db; do
    mkdir -p "$root/$name"
    for day in 01 02 03 04 05 06 07 08 09; do : > "$root/$name/app-202611$day.tar.gz"; : > "$root/$name/app-b-202611$day.tar.gz"; done
    : > "$root/$name/app-20261101.tar.gz.hold"
  done
  code=$repo; [ $side = old ] && code=$work/old
  cmd=$(sed -n 's/^15 .* backup cd \/opt\/backups && //p' "$code/ops/crontab" | sed "s#/srv/backups#$root#")
  { (cd "$code" && BACKUP_ROOT=$root ops/nightly.sh); echo "nightly=$?"; (cd "$code" && sh -c "$cmd"); echo "cron=$?"; (cd "$root" && find . -type f | sort); } > "$work/$side.out" 2>&1
done
diff "$work/old.out" "$work/new.out" && echo "identical: $(wc -l < "$work/new.out") lines"
grep -v '^\./' "$work/new.out"
rm -rf "$work"
