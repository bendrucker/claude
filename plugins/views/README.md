# Views

Live views the model draws on demand in a [Plannotator](https://github.com/backnotprop/plannotator) Inbox message, with buttons that send the session its next step.

## Contents

- **Skill**: [`views`](skills/views) builds a page from a `data.json` generator, posts it as an `html` block in an Inbox message, and answers the presses that come back. Ships a ready-made GitHub notification triage view.

## Tests

`bun test plugins/views`
