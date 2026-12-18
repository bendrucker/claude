# Things Plugin

Interacting with Things 3 task manager for Mac via Claude Code.

Uses only **public APIs** from Cultured Code. The URL scheme (`things:///`) handles writes, and JXA/AppleScript handles reads. No direct SQLite database access.

## Contents

### Skills

The `url` and `jxa` skills drive Things through this machine's CLI. `triage` runs on the tools of the Things MCP server built into Things (`thingscli mcp`), which reaches Things from any machine through tailgate.

- **url**: URL scheme operations (add, update, json, show, search, reorder) plus quick inbox capture, with xcall verification.
- **jxa**: JXA/AppleScript read operations, queries, filtering, logbook analysis.
- **triage**: Today list triage: group, prioritize, defer, reorder, over the Things MCP tools.

### Scripts

- `scripts/jxa/`: JXA scripts (`osascript`) returning JSON: `find-todos.js`, `get-todo.js`, `query-list.js`, `search-todos.js`, `query-logbook.js`, `query-metadata.js`, and `create-tags.js`, the one write the URL scheme cannot express.
- `scripts/format-output.ts`: Generic stdin JSON → table formatter with `--json`, `--columns`, `--count-prefix`.
- `scripts/url.ts`: URL scheme wrapper with auth token, encoding, and bulk update via JSON command.
- `scripts/reorder.ts`: List reordering via URL scheme (bun TypeScript, reuses `url.ts` exports).

Write verification uses the `x-callback-url` plugin's `xcall` skill.

## Testing

```bash
bun test plugins/things
```
