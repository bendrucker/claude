#!/usr/bin/env bash
# Run deploy/backup.sh against a fake host directory: ssh, scp and rsync are local shims.
set -euo pipefail
repo=$(pwd)
sim=$(mktemp -d)
export FAKE="$sim/host"
mkdir -p "$sim/bin" "$FAKE/opt/fleet-backup" "$FAKE/usr/local/bin" "$FAKE/etc/cron.d" "$sim/before" "$sim/snaps"
cat > "$sim/bin/rsync" <<'S'
#!/usr/bin/env bash
args=("$@"); last=${args[-1]}; args[-1]="$FAKE${last#*:}"
exec /usr/bin/rsync "${args[@]}"
S
cat > "$sim/bin/ssh" <<'S'
#!/usr/bin/env bash
cmd=${2//\/opt\//$FAKE\/opt\/}
exec bash -c "${cmd//\/usr\/local\//$FAKE\/usr\/local\/}"
S
cat > "$sim/bin/scp" <<'S'
#!/usr/bin/env bash
exec cp "$1" "$FAKE${2#*:}"
S
chmod +x "$sim"/bin/*
export PATH="$sim/bin:$PATH"
git archive HEAD | tar -x -C "$sim/before"

echo "== 1. current deploy (HEAD)"; bash "$sim/before/deploy/backup.sh" 2>&1
echo "== 2. unchanged deploy script with the new dependency (expected to fail)"
cp -R "$sim/before" "$sim/naive"
cp "$repo/packages/backup/package.json" "$sim/naive/packages/backup/"
cp "$repo/packages/backup/src/age.ts" "$sim/naive/packages/backup/src/"
cp -R "$FAKE" "$sim/host.saved"
bash "$sim/naive/deploy/backup.sh" 2>&1 || echo "exit $?"
rm -rf "$FAKE"; mv "$sim/host.saved" "$FAKE"
echo "== 3. new deploy over the current layout"; bash "$repo/deploy/backup.sh" 2>&1
ls -ld "$FAKE/opt/fleet-backup"; ls "$FAKE/opt/fleet-backup" "$FAKE/opt/fleet-backup/packages"
readlink "$FAKE/usr/local/bin/fleet-backup"
for d in 0 10 29 31 90; do touch "$sim/snaps/$(date -u -d "-$d days" +%F).tar"; done
echo "== 4. the installed crontab commands"
cd "$sim"
grep fleet-backup "$FAKE/etc/cron.d/fleet-backup" | grep -v '^#' | while read -r _ _ _ _ _ _ _ sub _ rest; do
  echo "\$ fleet-backup $sub <snaps> $rest"
  "$FAKE/usr/local/bin/fleet-backup" "$sub" "$sim/snaps" $rest || echo "exit $?"
done
rm -rf "$sim"
