#!/usr/bin/env bash
# usage: run.sh old|new <case>. Runs the case against a fresh spool, then dumps the spool.
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
if [ "$1" = old ]; then root=$here/old; else root=$repo; fi
notify() {
  if [ "$side" = old ]; then "$root/bin/notify.sh" "$@"; else bun "$root/src/notify.ts" "$@"; fi
}
side=$1
work=$(mktemp -d)
export ALERT_SPOOL=$work/spool
. "$2"
status=$?
[ -d "$ALERT_SPOOL" ] || echo "(no spool dir)"
for f in "$ALERT_SPOOL"/*; do [ -e "$f" ] && { echo "== ${f##*/}"; cat "$f"; }; done
rm -rf "$work"
exit $status
