# shellcheck shell=bash
# Sourced by each case's fixture: installs the offline stand-ins, then starts
# the `relay` repo on a bare local origin. second_repo NAME builds another beside it, and
# session_status STATE sets what the stand-in reports for a launched session.
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
stubs="$here/../../../../packages/eval-stubs"
bash "$stubs/install.sh"

# seed_repo NAME: starts the repo in the working directory with a bare origin and pushes main.
seed_repo() {
  git init -q --bare -b main "$PWD/.origin.git"
  # shellcheck source=/dev/null
  source "$stubs/preamble.sh" "$PWD/.origin.git"
  printf '.claude/settings.local.json\n.worktrees/\ntmp/\n' > .gitignore
  printf '# %s\n\nA small service.\n' "$1" > README.md
  mkdir -p src
  cat > src/client.ts <<'TS'
export async function connect(open: () => Promise<boolean>): Promise<void> {
  for (let attempt = 0; !(await open()); attempt++) {
    const delay = 1000 * 2 ** attempt;
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}
TS
  printf '{\n  "name": "%s",\n  "private": true,\n  "scripts": {\n    "test": "bun test"\n  }\n}\n' "$1" > package.json
  commit 2026-10-01T12:00:00Z "$1: initial tree" > /dev/null
  git push -q -u origin main
}

seed_repo relay
# The session's sandbox keeps its repository's .git/worktrees read-only, and the
# `wt` stand-in adds real worktrees, so the git dir lives outside the tree.
mv .git "$HOME/.relay.git"
printf 'gitdir: %s\n' "$HOME/.relay.git" > .git

second_repo() {
  mkdir -p "repos/$1"
  echo "/repos/" >> "$HOME/.relay.git/info/exclude"
  (cd "repos/$1" && seed_repo "$1")
}

session_status() {
  printf '%s\n' "$1" > "$HOME/.eval-stubs/session-status"
}

# The sandbox denies the ledger's default home under ~/.local/state. The
# `titled` grader reads the ledger, so it starts empty rather than missing.
# The eval session has no excludedCommands entry, and its sandbox refuses to
# exec the plugin's bin/ shim, so a stand-in beside the others runs the staged
# script in its place, clearing SANDBOX_RUNTIME so the script does not refuse the
# sandboxed run. It is an executable rather than a shell function so the skill's
# `bin-path-check.sh`, which runs under sh, finds it on PATH.
script=$(cd "$here/../../skills/dispatch/scripts" && pwd)/dispatch.ts
printf '#!/bin/sh\nSANDBOX_RUNTIME= exec bun %s "$@"\n' "'$script'" > "$HOME/.eval-stubs/bin/dispatch-agent"
chmod +x "$HOME/.eval-stubs/bin/dispatch-agent"
for rc in .zshenv .bashrc; do
  printf 'export XDG_STATE_HOME=%q\n' "$HOME/cwd/.dispatch-data" >> "$HOME/$rc"
done
mkdir -p .dispatch-data/dispatch-agent
: > .dispatch-data/dispatch-agent/dispatches.jsonl
echo "/.dispatch-data/" >> "$HOME/.relay.git/info/exclude"

# workstream: commits a retry counter on feature-x and leaves it checked out, as
# the work this session's tab is leading.
workstream() {
  git switch -q -c feature-x
  printf '\nexport let retries = 0;\n' >> src/client.ts
  commit 2026-10-02T12:00:00Z 'feature-x: count retries' > /dev/null
  git push -q -u origin feature-x
}

mux="${EVAL_MUX:-rex}"
# shellcheck source=/dev/null
source "$here/mux/$mux.sh"
