# Rex

Ben's conventions for working beside him in Rex. Rex's own `rex` skill, which `rex skill setup` installs, covers the commands.

## Contents

- **Skill**: [`workspace`](skills/workspace) holds pane placement, file and page viewing, co-editing in nvim, and peer conventions
- **Script**: [`nvim.ts`](skills/workspace/scripts/nvim.ts) reads and edits the live buffer of an nvim listening on a socket
- **MCP server**: [`src/mcp`](src/mcp) serves a read-only view of Rex panes over stdio for tailgate

## Observability

Keep the skill while it is used. Trim or remove it when a signal shows it is a no-op.

- Dispatch use: ledger rows with `mux=rex` from [`dispatch`](../dispatch). Rows that never appear mean Rex hand-offs bypass the convention.
- Live-buffer reads: in sessions that open nvim with `--listen`, the share of assistant replies and `replace` calls preceded by an `nvim.ts read`, `selection`, or `cursor` call in the same turn, queried through `observability:session`. A low share means answers come from the stale file on disk.
- W12 prompts: `W12` in `rex capture` output or tool results from those sessions, through `observability:session`. Any hit means a disk write raced the buffer, so the rule against it is not holding.

## Tests

`bun test plugins/rex` runs the nvim script's and MCP server's tests. `bun test ./plugins/rex/skills/workspace/scripts/nvim.integration.ts` drives a headless nvim through its socket. `bun test ./plugins/rex/src/mcp/rex.integration.ts` runs the MCP server against the Rex server on this machine.
