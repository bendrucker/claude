---
fail: []
---
<rewrite>
#!/usr/bin/env sh
# Usage: install-taps [dotfiles-root]
#
# Tap and trust the taps declared in the Brewfiles before `brew bundle` runs.
# Cloning stays here rather than in `brew bundle` for two reasons: the HTTPS pin
# below, and one unreachable tap failing only itself rather than the whole
# bundle. `brew bundle` applies the Brewfiles' `trusted: true` too late for its
# outdated check, so a run starting without trust skips upgrading tap formulae.
#
# Every `brew` call pays ~400ms of Ruby startup, so `brew tap` runs only when a
# tap's directory is missing or holds `.git/shallow`.
set -e

DOTFILES_ROOT="${1:-$(cd "$(dirname "$0")/.." && pwd -P)}"

# Not a ${:=} default, which would swallow a failing brew and leave the path
# empty, re-tapping everything on every run.
if [ -z "${HOMEBREW_REPOSITORY-}" ]; then
  HOMEBREW_REPOSITORY=$(brew --repository)
fi

taps=$(brew bundle list --file "$DOTFILES_ROOT/Brewfile" --tap)
failed=""

for tap in $taps; do
  name=$(printf '%s/homebrew-%s' "${tap%%/*}" "${tap#*/}" | tr '[:upper:]' '[:lower:]')
  path="$HOMEBREW_REPOSITORY/Library/Taps/$name"
  if [ ! -d "$path" ] || [ -f "$path/.git/shallow" ]; then
    brew tap "$tap" || failed="$failed $tap"
  fi
done

[ -z "$failed" ] || echo "WARNING: taps that could not be tapped:$failed" >&2
[ -n "$taps" ] || exit 0

# shellcheck disable=SC2086 # tap names never contain whitespace
brew trust --tap $taps >/dev/null ||
  echo "WARNING: brew trust failed - brew bundle will not upgrade tap formulae this run" >&2
</rewrite>

Cut the tour of a first run on a new machine or CI runner, and the asides that `brew trust` takes every tap at once and records missing taps without complaint.
