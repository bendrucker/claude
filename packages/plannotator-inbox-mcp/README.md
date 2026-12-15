# Plannotator Inbox MCP

The Plannotator Inbox's stdio MCP server, `plannotator inbox mcp`, wrapped so every call comes from one agent. [tailgate](https://github.com/bendrucker/tailgate) spawns it and serves it to claude.ai behind its OAuth and tailnet policy, the same way it serves the Things and Rex servers.

## Why a wrapper

The shim gives a raw MCP client a new `ses_` session per process, and tailgate starts a process per MCP session. A remote client would then be a stranger to the Inbox on every connection: `read_thread`'s default `asked_by: "me"` would find nothing it sent earlier.

`stdio.ts` runs the shim as a child and rewrites the JSON-RPC between them:

- `tools/list`: drops `agent_session`, `agent_name` and `agent_host` from each tool's input schema, so the client doesn't fill them.
- `tools/call`: removes any of those the client sent anyway and writes `INBOX_MCP_SESSION` and `INBOX_MCP_NAME` into the tools whose schema declares them. `resolve_message` gets the session only with `moved_to`, as the shim fills it.

A call that arrives before the client listed tools, as after a reconnect with a cached list, waits for the wrapper's own `tools/list`, which it keeps from the client.

Everything else is the shim's: it fills `project_path` from `PLANNOTATOR_CWD`, starts a stopped Inbox, and reaches `/mcp` on loopback, so the Inbox's own boundary for `/mcp` still holds. All 13 Inbox tools are served, writes included.

## Retiring this package

This package exists only until `plannotator inbox mcp` can pin its own identity. The replacement is a `--session <id> [--name <name>]` flag on the shim, drafted on the [`inbox-mcp-session`](https://github.com/bendrucker/plannotator/tree/inbox-mcp-session) branch of bendrucker/plannotator and not yet upstream. Once a Plannotator release has it, point the tailgate entry at the CLI directly:

```jsonc
"command": "<path to plannotator>",
"args": ["inbox", "mcp", "--session", "claude-ai", "--name", "Claude"],
"env": ["PLANNOTATOR_CWD=<folder>"],
```

Then remove this package:

1. Delete `packages/plannotator-inbox-mcp/`.
2. Delete the `!packages/plannotator-inbox-mcp/fixtures/` line and its comment from the root `.gitignore`.
3. Run `bun install` to drop the workspace from `bun.lock`.

Nothing else in this repo imports or references it. The flag differs in one way: it doesn't hide `agent_session` and `agent_name` from the client, so a client that names its own session still wins.

## Environment

| Variable | Default | |
| --- | --- | --- |
| `PLANNOTATOR_BIN` | `plannotator` | The Plannotator CLI |
| `PLANNOTATOR_CWD` | the process's folder | The folder whose project row the client's threads land in, unless a call names `project_path` |
| `INBOX_MCP_SESSION` | `claude-ai` | The agent session every call is filed under |
| `INBOX_MCP_NAME` | `Claude` | How the Inbox shows the agent |

## Deployment

A claude.ai custom connector belongs to the account, so every Claude surface it is enabled in, Claude Duet included, writes as this one agent.

```jsonc
{
  "name": "plannotator",
  "transport": "stdio",
  "command": "/opt/homebrew/bin/bun",
  "args": ["<checkout>/packages/plannotator-inbox-mcp/stdio.ts"],
  "env": ["PLANNOTATOR_BIN=<path to plannotator>", "PLANNOTATOR_CWD=<folder>"],
  "max_children": 4,
  "idle_timeout": "30m",
}
```

Pair it with a policy rule for the same tailnet identity as the Things upstream, then send tailgate `SIGHUP`.

## Tests

`bun test packages/plannotator-inbox-mcp` runs the rewriter and the wrapper against a fake shim. `stdio.integration.ts` runs it against the real CLI and a scratch Inbox, and needs `plannotator` on `PATH`.
