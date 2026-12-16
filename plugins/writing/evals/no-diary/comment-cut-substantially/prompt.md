no-diary the comments in `scripts/install-taps`. Cut the prose substantially.

```sh
#!/usr/bin/env sh
# Usage: install-taps [dotfiles-root]
#
# Tap and trust the taps declared in the Brewfiles before `brew bundle` runs.
# Cloning stays here rather than in `brew bundle` for two reasons: the HTTPS pin
# below, and one unreachable tap failing only itself rather than the whole
# bundle.
#
# The Brewfiles declare trust too, as `trusted: true` on each `tap` line, but
# `brew bundle` applies that too late for its own upgrade check. A run that
# starts without the trust store warns that it cannot check whether a tap
# formula is outdated, and leaves it at the installed version even once the tap
# is trusted. Only the next run upgrades it. Trusting here means the first
# bundle on a new machine, or on a CI runner, upgrades tap formulae the same
# way it upgrades core ones.
#
# Every `brew` call pays ~400ms of Ruby startup, so the steady-state run makes
# two of them rather than two per tap. A tap needs `brew tap` only when its
# directory is missing or holds `.git/shallow`, the same two file tests
# Homebrew's own Tap#installed? and Tap#shallow? use.
# `brew trust` takes every tap at once.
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

# `brew trust` records a tap that is not on disk without complaint, so one that
# failed to clone above is trusted along with the rest.
# shellcheck disable=SC2086 # tap names never contain whitespace
brew trust --tap $taps >/dev/null ||
  echo "WARNING: brew trust failed - brew bundle will not upgrade tap formulae this run" >&2
```
