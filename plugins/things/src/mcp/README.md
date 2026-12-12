# Things MCP Server

An MCP server exposing Things 3 over stdio. It speaks JSON-RPC on stdin and stdout, contains no auth code, and opens no socket.

[tailgate](https://github.com/bendrucker/tailgate) supplies everything this server does not. It is an OAuth 2.0 resource server published through Tailscale Funnel, and it spawns this server as a child process, so reaching Things from a phone or a laptop goes through tailgate's OAuth flow, token introspection, audience validation, and per-identity policy.

```text
phone / laptop / claude.ai / Claude Code
                    │ OAuth
                    ▼
           Tailscale Funnel ──► tailgate ──► things stdio (child process)
                                    │ introspect, audience, policy
                                    ▼
                                  tsidp
```

Identity comes from [tsidp](https://tailscale.com/docs/features/tsidp), so a caller's identity is their tailnet login.

## Claude Code as a Client

`scripts/mcp-setup.ts` configures a machine and logs it in:

```bash
bun scripts/mcp-setup.ts https://<node>.<tailnet>.ts.net/mcp/things
```

It takes the URL from `THINGS_MCP_URL` when given no argument, which keeps the tailnet hostname out of the repo. Run against an entry that already names that URL, it logs in and leaves the entry alone, which is what a tailgate restart calls for.

The URL has to match the upstream's canonical resource URI byte for byte. tailgate compares a token's audience as an exact string on both sides, so a URL differing by a trailing slash authenticates and then fails every call. The script rejects one, along with a query, a fragment, and a bare origin.

The entry goes in at user scope rather than a tracked `.mcp.json`, because the URL names the tailnet. Consent happens in a browser on a tailnet device and binds to a tailnet identity, not to whichever Claude account the machine is signed into.

Tokens live in tailgate's memory, so restarting it costs one login per machine. Reload configuration with `SIGHUP`, which leaves issued tokens alone.

## Stdout Discipline

stdout carries JSON-RPC framing and nothing else. One stray line of output desynchronizes the client, which then reports parse errors that don't identify what printed the line.

This constrains more than `stdio.ts`. The tools reuse the plugin's CLI scripts (`scripts/url.ts`, `scripts/inbox.ts`, `scripts/reorder.ts`, `scripts/ensure-running.ts`), and those scripts print for their own human callers. Four rules keep the two uses apart:

- Printing belongs under `import.meta.main`. A function called by both the CLI and a tool returns its result and lets the CLI print it.
- Diagnostics go to stderr. tailgate captures child stderr into its logs, which is where a production failure gets read.
- A spawned subprocess pipes both streams. `src/mcp/jxa.ts` and `xcall` in `scripts/url.ts` capture output rather than inheriting it.
- Bun's `$` inherits stdout unless told otherwise, so the Launch Services handoff in `scripts/url.ts` runs `.quiet()` and forwards what it captured to stderr.

`stdio.test.ts` drives a real handshake and fails on any stdout line that will not parse, which catches a new print anywhere in the import closure.

## Tools

Reads query Things' SQLite database directly, opened read-only, so a read never sends Things an event or brings it forward: `list_todos`, `get_todo`, `find_todos`, `search_todos`, `query_logbook`, `list_metadata`. `src/db/` holds the adapter described in [Database](#database).

Writes go through the `things:///` URL scheme, handed to Launch Services with `open -g` so Things stays in the background: `add_todo`, `add_project`, `update_todos`, `update_project`, `capture_inbox`, `reorder_todos`. Tag creation and `delete_todos` send Apple Events through the `mac` plugin's JXA runner, as the writes the URL scheme cannot express. Both start Things in the background first when it is not running, and never activate it.

`delete_todos` sends Things' scripting `delete`, which moves a todo to the Trash rather than erasing it. Erasing would take `empty trash`, which empties the whole list, so no tool sends it. Every id resolves before the first delete, so one unknown id fails the call with nothing moved.

Every write but `reorder_todos` maps its arguments through the one `ATTRIBUTES` table in `tools.ts`, which holds each argument's URL-scheme param name and how a list value joins. Things ignores a param it does not recognize and reports success anyway, so a param name spelled per call site can be wrong for a long time without anything saying so. `reorder_todos` sits outside the table, building its own `when` update in `scripts/reorder.ts`.

`registerTools` takes a `ThingsClient` carrying the database reader, the URL sender, the tag requirer, the clock, the sleep, and the delete. `tools.test.ts` passes a fake whose sender applies each URL to an in-memory fixture database, and drives each tool through a real in-memory MCP round trip.

A write links to what it touched under `THINGS_LINK_BASE`, defaulting to `things:///show?id=`. Set it in the environment tailgate spawns this server with, since a child process cannot read plugin options.

`capture_inbox` accepts an optional `session_id` and `directory`. Given a `session_id` it appends a resume command to the todo's notes. `directory` is a parameter because this process runs as tailgate's child, whose working directory has nothing to do with the session being attributed.

## Write Confirmation

The URL scheme reports nothing back to a background `open`, so every write confirms itself against the database. After sending, it polls every 100ms for up to 10s until the change lands, then returns `confirmed: true` with the stored state of what it touched: the todo for `add_todo`, every todo for `capture_inbox` and `update_todos`, the project for `add_project` and `update_project`, the list placement for `reorder_todos`, and the trashed flag for `delete_todos`.

- A create lands when a todo or project with the sent title appears, created no earlier than a second before the send and absent from a snapshot taken before it.
- An update lands when each id's `userModificationDate` moves. Things leaves it alone for an update that changes nothing, so such a call returns `confirmed: false` with the ids in `unconfirmed` and the stored state, after the full 10s.
- `reorder_todos` sends its second step only after the first lands, and fails naming the ids that did not move.

A write that never lands returns `confirmed: false` and a `note`. For a create, the note warns that a retry can duplicate the todo, since Things may still apply the first URL.

`update_todos` checks every id against the database before sending, so an unknown id fails the call with nothing written.

## Reminders

`add_todo` and `update_todos` take `reminder` as a 24-hour `HH:MM`, sent as `when@HH:MM`, the URL scheme's only way to set one. A reminder needs a day: `add_todo` defaults `when` to `today`, and `update_todos` without `when` keeps each todo's own date. A todo with no date, or a `when` of `anytime` or `someday`, fails the call.

## Headings

List reads report each todo's heading by name and id, and a todo under a heading reports the heading's project.

- `add_project` takes `headings`, each with the todos filed under it. A project carrying any goes through the `json` command, since `add-project` has no heading param and a heading exists only as an entry in a JSON project's `items`.
- `add_todo` and `update_todos` take `heading` or `heading_id`. Things applies either only within the todo's project and ignores one it does not find, filing the todo at the project's top level and reporting success. Pairing a heading with `list` or `list_id` moves a todo under a heading in another project.

The URL scheme cannot add a heading to an existing project, rename one, archive one, or reorder them. The JSON command updates only to-dos and projects, and a project's `items` is create-only.

## Tags

Things refuses to apply a tag that does not already exist and reports success anyway, so a write naming an unknown tag lands with that tag missing and nothing said about it. Every tag-carrying write (`add_todo`, `add_project`, `update_todos`, `capture_inbox`) therefore resolves its tags against Things before dispatching:

- A tag that exists is sent under the casing Things stores, so `CLAUDE` and `claude` are one tag rather than two spellings of it.
- A tag that does not exist fails the call, naming it alongside the tags Things holds. Nothing is written.
- `create_tags: true` creates the missing ones first, which is how a caller opts into growing the tag namespace.

The tag list is read from the database once per process and held. A miss refetches once before it becomes a failure, so a tag created in the Things UI mid-session resolves rather than being rejected from a stale cache.

`update_todos` resolves both `tags` and `add_tags` before its first batch, because a rejection landing partway through would leave the earlier batches written.

The CLI paths share the requirer. `inbox.ts` resolves its capture tags, and `url.ts` resolves the `tags` and `add-tags` params of any command it dispatches, taking `--create-tags` where the tools take `create_tags`. A raw `json data=...` payload is the one write that skips the gate, since its tags are already inside a JSON document the CLI hands through untouched.

## Response Size

A list read returns a preview of each todo's notes, capped at `NOTES_PREVIEW_CHARS`, rather than the whole thing. Notes are the bulk of a payload, so a read that carried them in full would fit a few dozen todos where the preview fits a few hundred. `get_todo` serves one todo's full notes and checklist items, and reaches completed and trashed todos too.

`list_todos`, `find_todos`, `search_todos`, and `query_logbook` each take a `limit`, applied in the query.

Past that, a read that still exceeds 32KB drops items from the end and returns `{truncated, returned, total, note, items}` instead of the bare list. The `note` names an action that tool actually supports: a narrower tag or project for `find_todos`, a smaller `limit` for `list_todos`, and for `query_logbook`, re-querying with `end` set to the `stopped` time of the last item returned. A payload within budget is returned unchanged.

The cap is about framing, not about the client's context: the payload is a JSON string nested in the JSON-RPC envelope, so escaping can roughly double it, and a proxy reading the line with Go's default `bufio.Scanner` drops anything past 64KB without saying why.

## Text Search

`search_todos` matches a literal substring against a todo's title, its notes, or both, case-insensitively for ASCII, most recently modified first. `%` and `_` match themselves. It covers open todos, and completed and canceled ones too with `include_logbook`.

`list_todos` does not accept the logbook, which holds tens of thousands of items with nothing to narrow by. `query_logbook` bounds it by the date each todo was completed or canceled.

## Database

`src/db/schema.ts` is the one module that knows Things' SQLite layout, which Cultured Code does not document. `REQUIRED_SCHEMA` lists every table and column the adapter reads, and opening the database checks it, so a Things update that renames a column fails the first read and names what is missing. Codes the adapter has not seen, such as a new status value, throw `ThingsSchemaError` rather than reading as a default.

`findDatabase` picks the most recently modified `main.sqlite` under Things' group container. `THINGS_DATABASE` overrides the path. The database opens read-only without `immutable`, so it sees Things' writes as they land in the WAL.

`src/db/queries.ts` holds the reads, each validating its rows with zod. `src/db/fixture.ts` builds an in-memory database with the required schema and `make*` builders for tests.

`src/db/smoke.integration.ts` runs against the live database: it checks the schema, decodes every open todo, a year of logbook, and all metadata, and compares each list's ids and order with what Things reports over JXA. Run it after a Things update:

```bash
bun test ./src/db/smoke.integration.ts
```

## Layout

- `stdio.ts`: the entry point. Constructs the server, registers the tools, connects the stdio transport.
- `tools.ts`: the tool registrations, reading through `src/db/` and writing through the plugin's URL modules.
- `landing.ts`: the polling that confirms a write landed.
- `tags.ts`: resolves a write's tags against Things and creates missing ones on request.
- `jxa.ts`: locates the `mac` plugin's JXA runner by filesystem layout and spawns it.

## Local Development

Run from the plugin root, which is where `bun` resolves the paths below.

```bash
cd plugins/things
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"probe","version":"0"}}}' \
  '{"jsonrpc":"2.0","method":"notifications/initialized"}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' \
  | bun src/mcp/stdio.ts
```

Each message needs its own trailing newline. The transport frames on newlines, so a final line without one is never answered.

`bunx @modelcontextprotocol/inspector bun src/mcp/stdio.ts` gives the same thing interactively.

## Constraints

Every tool needs the Mac awake with a logged-in GUI session. Writes hand off to Launch Services and Apple Events, which need Things able to run. Mail to Things stays the capture path when the Mac is asleep.

The process that spawns this server needs access to Things' group container (`~/Library/Group Containers/JLMPQHK86H.com.culturedcode.ThingsMac`), which macOS guards as another app's data. Without it every read fails naming the container. Grant the spawning binary Full Disk Access, or approve the App Data prompt.

The first tag creation or delete prompts for a TCC Automation grant against the same binary. Approve it once in System Settings if the dialog is missed.
