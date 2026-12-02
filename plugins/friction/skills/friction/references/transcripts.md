# Transcripts Source

Session transcripts record every permission refusal and every reply that handed the user a command to run. `collect.sh transcripts` reads the JSONL under `FRICTION_TRANSCRIPTS_DIR` (default `~/.claude/projects`) and runs each file in [`queries/transcripts/`](../queries/transcripts/).

- `touches`: thread replies that give the user a shell block to run, by the cause the reply names (`automode`, `sandbox`, `reach`, `access`, `other`) and the machine. Each one is a step the user did by hand, which is what permission friction costs. Rank permission findings by touches.
- `denials`: calls auto mode or a permission rule refused, by mechanism, auto-mode reason tag, tool, and command head. A denial the agent recovered from on its own costs nothing. Use denials to explain a touch and to size its fix, and record one alone only when it recurs across days.

Hook denies are left out of both. They are gates the hook's own plugin owns.

## Fix Rungs

Start a permission finding's `fix` with the rung it takes, highest first:

1. `relocate:` move the work where the refused action is safe by construction: a cloud session, an `actions-sandbox` VM job, or an unattended job whose approval is a merged PR. Use it when the refusal is about damage to the host or credentials, or when a grant would let sandboxed code change tools or credentials.
2. `reshape:` a permitted form of the same action exists, such as a per-call `allowed_domains` in place of an escape.
3. `grant:` an allow rule, sandbox path, environment host, or credential, only when the action is low risk wherever it runs and the grant can't be reused for something worse.
4. `accept:` the refusal is correct. The fix sends the agent to the user's hands up front with one block, or nothing.

A refusal tagged Undermining Oversight or Safety Bypass Flag means the agent tried to work around a guard. Give it `reshape:` or `accept:`, never `grant:`.

`impact` is `high` when a cause cost three or more touches in a day, `moderate` for any other touch, and `low` for a denial with no touch.

## Targets

| Query | Type | Target |
| --- | --- | --- |
| `touches` | `permission` | `<cause> <machine>`, as the query prints them |
| `denials` | `permission` | `<kind> <tag or head>`: the tag when auto mode gave one, else the command head or tool |
