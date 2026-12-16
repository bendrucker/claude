# Rex

Conventions for driving the Rex terminal multiplexer from a session running inside it. Rex's native `rex` skill covers general mechanics.

## Contents

- **Skill**: [`rex`](skills/rex) holds the split, viewing, long-running-process, host, and peer conventions, and injects a compact view of the session's tabs and panes
- **Script**: [`nvim.ts`](skills/rex/scripts/nvim.ts) reads and edits the live buffer of an nvim listening on a socket
- **MCP server**: [`src/mcp`](src/mcp) serves a read-only view of Rex panes over stdio for tailgate

## Observability

Keep the skill while it is used and the native guide is not re-probed. Trim or remove it when either signal shows it is a no-op.

- Re-probes: the count of `rex __internal skill` and `rex <cmd> --help` calls in Rex sessions, queried through `observability:session`. A high count means the skill leaves mechanics unanswered.
- Dispatch use: ledger rows with `mux=rex` from [`dispatch`](../dispatch). Rows that never appear mean Rex hand-offs bypass the convention.
- Live-buffer reads: in sessions that open nvim with `--listen`, the share of assistant replies and `replace` calls preceded by an `nvim.ts read`, `selection`, or `cursor` call in the same turn, queried through `observability:session`. A low share means answers come from the stale file on disk.
- W12 prompts: `W12` in `rex capture` output or tool results from those sessions, through `observability:session`. Any hit means a disk write raced the buffer, so the rule against it is not holding.

## Tests

`bun test plugins/rex` runs the orientation script's, nvim script's, and MCP server's tests. `bun test ./plugins/rex/skills/rex/scripts/nvim.integration.ts` drives a headless nvim through its socket. `bun test ./plugins/rex/src/mcp/rex.integration.ts` runs the MCP server against the Rex server on this machine.
