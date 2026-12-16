# Rex MCP Server

A read-only MCP server over Rex panes. It lists every terminal pane with its foreground program and Claude Code status, and reads a pane's recent output. It speaks JSON-RPC on stdin and stdout, contains no auth code, and opens no socket.

[tailgate](https://github.com/bendrucker/tailgate) spawns it as a child process and owns OAuth, audience validation, and per-identity policy, the same way it serves the [Things server](../../../things/src/mcp/README.md).

## Tools

- `list_panes`: every terminal pane across every Rex session, with session, tab, block ID, foreground program, working directory, and the Claude Code state the pane reported over OSC 7501 (`working`, `blocked` with a kind, `done`).
- `read_pane`: the last lines of one pane's screen and scrollback, at most 400 lines and 32 KB. `block_id` must be a full block ID, so an argument can't reach the `rex` argv as a flag.

Both carry `readOnlyHint`. Nothing here sends keys, runs commands, or opens or closes panes. Pane output is untrusted text, and `read_pane`'s description says so to the client.

## Rex CLI

`rex.ts` drives the `rex` CLI with argument arrays, never a shell, and validates each JSON response with zod. A session, window, or block listing in an unexpected shape fails the tool call. A per-pane `block call` that fails leaves that pane's program, directory, or status empty, since a pane can exit between the listing and the call.

Listing costs two CLI calls per session and two per terminal pane. Fourteen panes list in about 0.4 seconds.

A failed command reports its subcommand and exit code to the client. rex's stderr can name a server address, so it goes to this process's stderr, which tailgate logs.

## Deployment

launchd's `PATH` doesn't include the Rex Server bundle, so set `REX_BIN` to the `rex` binary's absolute path in the upstream's `env`:

```jsonc
{
  "name": "rex",
  "transport": "stdio",
  "command": "/opt/homebrew/bin/bun",
  "args": ["<checkout>/plugins/rex/src/mcp/stdio.ts"],
  "env": ["REX_BIN=<Rex Server.app>/Contents/MacOS/rex"],
  "max_children": 8,
  "idle_timeout": "30m",
}
```

Pair it with a policy rule for the same tailnet identity as the Things upstream, then send tailgate `SIGHUP`.

## Local Development

```bash
cd plugins/rex
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"probe","version":"0"}}}' \
  '{"jsonrpc":"2.0","method":"notifications/initialized"}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"list_panes","arguments":{}}}' \
  | bun src/mcp/stdio.ts
```
