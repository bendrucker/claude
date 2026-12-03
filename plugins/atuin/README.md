# Atuin Plugin

Shell history for Claude Code, from [atuin](https://atuin.sh)'s local capture.

## Contents

- **Skill `history`**: answer "what did I run" questions from atuin's local capture.
- **Hooks**: record each Bash tool call in atuin history with author `claude-code`, so `atuin search --author '$all-agent'` lists what Claude ran. They do nothing where `atuin` is not on `PATH`.

## How It Works

Atuin records every shell command (with directory, exit code, duration, and hostname) into a SQLite db at `~/.local/share/atuin/history.db`. The skill queries that capture directly: `atuin search` and `atuin stats` for the common shapes, and a read-only DuckDB `ATTACH` for anything the CLI can't express. No ingest step and no separate index.

## Capture Setup

Shell capture is provisioned separately by the `atuin` dotfiles topic. The plugin ships the agent hooks itself because `atuin setup --only --agent-history` writes an absolute binary path into `~/.claude/settings.json`, which links into this repo.

## Tests

`bun test ./plugins/atuin/hooks/hooks.integration.ts` fires the hooks at the real `atuin` pinned in `mise.toml`.
