# Load

Paces Claude's heavy work to the machine it runs on. Unconfigured, it caps nothing and never reminds, so a VM can be saturated. On a machine shared with a person, configure it to remind the model to scale its work down as load climbs, with generous hard caps as a backstop.

## Configuration

Set these options under `pluginConfigs` in settings, keyed `load@<marketplace>`:

- `browserSessions`: refuses to launch an `agent-browser` session while this many already run on the machine. `0` caps nothing. Each agent is held to one session regardless.
- `caps`: `pool:limit:regex` entries. A Bash command matching an entry's regex is refused while `limit` processes in its pool already run, while it starts several at once (`&` in a loop, `xargs -P`), or under critical memory pressure. Entries sharing a pool share its limit. Running jobs are counted from `ps`, once per process tree, so wrappers and workers don't count twice. Write the regex to match only commands heavy enough to hold a slot: one that also matches a serial run of a single test file makes seconds of work wait behind minutes of it.
- `wait`: holds a capped command up to this many seconds for a slot before refusing it. `0` refuses at once, and the model then spends its own turns retrying. Set it near the wait at which CI would finish first.
- `overflow`: text that ends a refusal, naming where the work should go instead, such as pushing the branch for CI to run.
- `pressure`: reminds under memory pressure even while `remind` is `0`.

Thresholds are load average per core, named for what the mod does at each:

- `remind`: after any tool call, appends a reminder to the result once load reaches it or memory is under pressure. The reminder names the load, memory pressure, Claude sessions, and capped jobs running, and asks the model to weigh its next heavy step: defer it, narrow it, or lower its worker and thread counts. `0` ignores load. On macOS load average can climb while cores sit idle, so check it against CPU idle before relying on it.
- `warn`: a firmer reminder at this load, or under critical memory pressure, to start no heavy work the task doesn't need. Each agent hears each level once until the machine calms.
- `refuse`: refuses capped commands while load is above it. `0` turns it off.

[`user/settings.json`](../../user/settings.json) holds this repo's own values.

## Contents

- **Mod**: [`register.ts`](mod/register.ts) gates and holds `Bash` calls, paces every tool call, and closes an agent's browser sessions when it ends.
  - [`caps.ts`](mod/caps.ts) parses caps, samples the machine, and judges capped commands.
  - [`pace.ts`](mod/pace.ts) grades the machine and writes the reminder.
  - [`browser.ts`](mod/browser.ts) limits `agent-browser` to one session per agent and, when configured, a number of sessions machine-wide.
  - [`command.ts`](mod/command.ts) splits a command line into the simple commands both read.
- **Events**: launches, refusals, closes, reminders, and hook failures go to [`mod-events`](../mod-events/README.md) as `browser.*`, `cap.*`, `pace`, and `error`. `cap.*` carries how long the command was held as `duration_ms`. `session.start` carries any caps that failed to parse.

## Tests

`bun scripts/mod-test.ts load` runs the mod's tests.
