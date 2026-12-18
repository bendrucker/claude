# Budget Picker

Items that each cost something against one target, such as context loaded at session start, eval cases against a spend cap, or CI jobs against minutes. The user switches items on and off and watches the total move against the target and against today's total, then sends what to keep and what to drop. It fits a trade-off the session measured but can't settle alone, since what's worth its cost is the user's call.

## Build

```sh
mkdir -p tmp/views/budget
cp <skill-dir>/assets/budget.html tmp/views/budget/view.html
bun <skill-dir>/scripts/embed.ts tmp/views/budget/view.html tmp/views/budget/data.json
```

Write a `gen.ts` that measures each item's cost from the source, per [Files](../SKILL.md#files). [`assets/examples/budget.json`](../assets/examples/budget.json) is a filled example.

- `id`: names the budget, so a press on an older view can be told apart.
- `title`, `prompt`: what is being budgeted, and a few words on what the items are.
- `unit`: `tokens`, `min`, or `$` for dollars.
- `target`: the total to fit under. `baseline`: today's total, optional.
- `items[]`: `{ id, label, cost, required, recommended, note }`. A `required` item can't be switched off. `note` is the one fact that decides the item, such as how often it's used.

Items marked `recommended` or `required` start on. Pick a starting set that fits the target, so a user who agrees sends it in one press.

## Presses

| Action | Value | Do |
|--------|-------|----|
| `keep` | `{"budget":"<id>","keep":["github"],"drop":["figma"]}` | Apply the change, measure the new total, and post the next view with the measured figure beside the target |

Report the measured total, not the sum the page showed: costs interact, and the page only adds them.
