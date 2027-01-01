---
name: things
description: Load before finding, filing, or updating Things to-dos. Says which of the two Things MCP servers to call, since only the one on the Mac can read.
allowed-tools:
  - mcp__claude_ai_Things__CreateOrUpdateItems
  - mcp__claude_ai_Things_2__CreateOrUpdateItems
  - mcp__claude_ai_Things__FindItems
  - mcp__claude_ai_Things_2__FindItems
  - mcp__claude_ai_Things__GetListContents
  - mcp__claude_ai_Things_2__GetListContents
---

# Things

Reach Things only through its two MCP servers.

## Servers

Only the Mac server has `FindItems`, so recognize it by that tool. The connector prefix doesn't identify a server, since a second connector named Things becomes `mcp__claude_ai_Things_2__`.

| | Mac server | Remote server |
| --- | --- | --- |
| Runs | `thingscli mcp` in Things on the Mac, through Tailgate from other machines | Cultured Code's cloud |
| Reachable | While the Mac is online | Always |
| Reads | Everything | Nothing |
| Writes | Everything, including delete and reorder | Creates to-dos and projects, and updates one whose ID you have |
| Unknown tag, project, area, or heading | Fails the call | Ignores it and reports success |

Use the Mac server to find, count, dedupe, triage, or confirm. When it's absent, say so and stop.

Use the remote server to file a to-do, reminder, or project from a headless or cloud run, and to follow up on an ID the session already has, such as completing it or adding a PR link. When both are there, prefer the Mac server, because it catches mistakes.

## Writes

- `when` takes `yyyy-mm-dd`, `evening`, `anytime`, or `someday` on both servers, with `@hh:mm` after a date or `evening` for a reminder. Turn "tomorrow" or "next Friday" into a date. A new to-do with no `when` or list goes to the Inbox.
- `tags` replaces every tag and `add-tags` adds to them. To remove one, send `tags` without it.
- On the Mac server, `dryRun: true` shows what a call would change.
- End the notes of a to-do you file with `Session: ${CLAUDE_SESSION_ID}`, which `improve-claude-code` reads to recover the context.
- Link each to-do you report as `${user_config.link_base}<id>`, using the real ID the call returns.

## Remote Server

- IDs are the same on both servers. Save the ones `assignedIDs` returns where a later run can read them, such as a PR body, since this server can't look them up.
- An update returns `{}` whether or not it applied. Send only IDs, tags, and list names you know exist.
- Send each update in its own call. In a test, a call with one good ID and one wrong one applied neither.
- The Mac can take over a minute to show a remote write. Before calling an item missing, check that `lastUpdated` from the Mac server's `GetThingsCloudStatus` is later than the write.
