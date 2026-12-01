#!/usr/bin/env bash
# Run Claude Code with user settings from this repo (for testing before install)
#
# Usage:
#   ./dev.sh                           # Test the local settings
#   ./dev.sh --plugin-dir ./plugins/x  # Also test a local plugin
#   ./dev.sh --user-skills             # Also load user/skills as /dev:<skill>

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# --settings takes one file, so join the user and managed layers the way
# Claude Code does: objects merge by key, lists and hooks concatenate, and the
# managed scalar wins. An installed drop-in still loads beside it and outranks
# it, so a scalar edit in managed/settings.json shows only where none is installed.
settings="$(mktemp)"
jq --slurp '
  def merge($a; $b):
    if ($a | type) == "object" and ($b | type) == "object" then
      reduce ($b | keys_unsorted[]) as $k ($a; .[$k] = merge($a[$k]; $b[$k]))
    elif ($a | type) == "array" and ($b | type) == "array" then $a + $b
    elif $b == null then $a
    else $b end;
  merge(.[0]; .[1])
' "$SCRIPT_DIR/user/settings.json" "$SCRIPT_DIR/managed/settings.json" >"$settings"

args=()
for arg in "$@"; do
  if [[ "$arg" == "--user-skills" ]]; then
    # Load this checkout's user/skills as a plugin named "dev", so /dev:<skill>
    # runs the branch's version beside the deployed one.
    plugin="$(mktemp -d)"
    mkdir -p "$plugin/.claude-plugin" "$plugin/skills"
    echo '{"name":"dev","description":"Skills from a bendrucker/claude checkout"}' >"$plugin/.claude-plugin/plugin.json"
    for skill in "$SCRIPT_DIR"/user/skills/*/; do
      ln -s "${skill%/}" "$plugin/skills/$(basename "$skill")"
    done
    args+=(--plugin-dir "$plugin")
  else
    args+=("$arg")
  fi
done

exec claude \
  --setting-sources local,project \
  --settings "$settings" \
  "${args[@]}"
