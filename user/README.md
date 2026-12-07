# User Configuration

This directory contains user-level Claude Code configuration, symlinked to `~/.claude/`.

The [claude topic](https://github.com/bendrucker/dotfiles/tree/main/claude) in dotfiles creates the symlinks.

## Contents

- `CLAUDE.md` - Global instructions that apply to all projects
- `settings.json` - User settings (plugins, permissions, sandbox, hooks)
- `hooks/` - User-level hooks that run across all projects
  - `worktree/` - Validates bash commands in worktrunk worktrees
  - `webfetch-block/` - Steers WebFetch calls toward better tools
  - `herdr-agent-state.sh` - Reports session identity to herdr

## Vendored Hook

`hooks/herdr-agent-state.sh` is herdr's file. Its installer writes it to `~/.claude/hooks/`, which is this directory through the symlink, and bumps `HERDR_INTEGRATION_VERSION` inside it when the contents change. The path is gitignored so the installer's write never dirties the deployed clone. The nightly `claude-upgrade` in dotfiles reruns the installer after each sync, so the deployed copy always matches the installed herdr. A fresh clone has no script until that runs.

The `SessionStart` entry that runs it is committed in `settings.json` in `$HOME` form. herdr's installer matches its own entry by exact command string, so it cannot recognize that form and appends a duplicate absolute-path entry on every install. `claude-upgrade` discards that edit. herdr's status check reads only the script's version marker, so the discarded edit costs nothing.

## Atuin

`atuin setup` owns its `atuin hook claude-code` entries in the deployed `settings.json`. They are not committed. `claude-sync` in dotfiles strips them before its dirty-tree gate, pulls, then reruns `atuin setup --only --agent-history --agents claude-code`. The deployed copy ends up with the hooks the installed atuin writes.

## Rex

`rex skill setup` owns `skills/rex/` and its `SessionStart` entry in the deployed `settings.json`. Neither is committed. `claude-sync` in dotfiles strips Rex's entry before its dirty-tree gate, pulls, then reruns setup, so the deployed copy carries whatever the installed Rex writes. The skill path is gitignored.

`bun scripts/check-hook-paths.ts` fails if a hook command in either settings file points at a `~/.claude/` or `$CLAUDE_PROJECT_DIR/` path this repo does not ship. That catches a hook path outliving the script it named. The herdr script is exempt because its installer ships it.
