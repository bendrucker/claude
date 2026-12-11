# User Configuration

This directory contains user-level Claude Code configuration, symlinked to `~/.claude/`.

The [claude topic](https://github.com/bendrucker/dotfiles/tree/main/claude) in dotfiles creates the symlinks.

## Contents

- `CLAUDE.md` - Global instructions that apply to all projects
- `settings.json` - User settings (plugins, permissions, sandbox, hooks)
- `hooks/` - User-level hooks that run across all projects
  - `worktree/` - Validates bash commands in worktrunk worktrees
  - `webfetch-block/` - Steers WebFetch calls toward better tools

## Atuin

`atuin setup` owns its `atuin hook claude-code` entries in the deployed `settings.json`. They are not committed. `claude-sync` in dotfiles strips them before its dirty-tree gate, pulls, then reruns `atuin setup --only --agent-history --agents claude-code`. The deployed copy ends up with the hooks the installed atuin writes.

## Rex

`rex skill setup` owns `skills/rex/` and its `SessionStart` entry in the deployed `settings.json`. Neither is committed. `claude-sync` in dotfiles strips Rex's entry before its dirty-tree gate, pulls, then reruns setup, so the deployed copy carries whatever the installed Rex writes. The skill path is gitignored.

`bun scripts/check-hook-paths.ts` fails if a hook command in either settings file points at a `~/.claude/` or `$CLAUDE_PROJECT_DIR/` path this repo does not ship. That catches a hook path outliving the script it named.
