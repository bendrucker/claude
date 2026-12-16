# Session Limit

Steer the model to wind down before a usage block runs out.

## Configuration

`overage` (default `false`): set it on accounts with extra usage so the exhausted-block message warns that further requests spend overage credits.

`muted` (default `false`): skip the notices on this machine. Claude Code reads `pluginConfigs` from user settings, managed settings, and `--settings`, and ignores it in `settings.local.json`. To keep the mute to one machine, set it in a managed-settings drop-in that only that machine has:

```json
{ "pluginConfigs": { "session-limit@bendrucker": { "options": { "muted": true } } } }
```

`/session-limit off` mutes one session, and `/session-limit on` unmutes it over the machine default. Bare `/session-limit` shows which applies, and `claude plugin configure session-limit@bendrucker` shows whether `muted` is set. A muted crossing still counts as announced and is logged as a `muted` event.

## Contents

- **Mod**: [`register.ts`](mod/register.ts) reads the rate-limit windows on each `session.measure` and appends guidance mid-turn when a window crosses a band. Each append is logged through [`mod-events`](../mod-events/README.md) as an `inject` event, and a landed append prints a one-line summary to the transcript. Bands re-arm after `/clear` and `/resume`.
- **Bands**: [`bands.ts`](mod/bands.ts) holds the thresholds and their guidance. Each band fires once per block and re-arms when the window resets. A notice states the time left before the reset as well as the wall time, since the model has no clock. Below the exhausted band, a window on pace to reset before it runs out, projected from its average pace so far, gets no notice, since any usage notice makes the model cut scope. The mod logs a `paced` event instead and re-checks on each measurement. A late burst can outrun that projection, and the exhausted band covers it.
- **Types**: [`types/index.d.ts`](types/index.d.ts) declares the announced-band state.

## Tests

`bun scripts/mod-test.ts session-limit`

The [`reset`](evals/reset/) eval measures whether a notice makes the model cut scope.
