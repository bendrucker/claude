# Decision Deck

Open design questions as a deck: one question per card with its options, each option's effort and trade-offs, and the agent's pick marked. The user steps through, changes picks or leaves a question open, then sends every answer at once from a review card. It fits a plan or design doc with several questions the session can't settle alone.

## Build

```sh
mkdir -p tmp/views/decisions
cp <skill-dir>/assets/decisions.html tmp/views/decisions/view.html
bun <skill-dir>/scripts/embed.ts tmp/views/decisions/view.html tmp/views/decisions/data.json
```

The session writes `data.json` itself from the questions it holds. [`assets/examples/decisions.json`](../assets/examples/decisions.json) is a filled example.

- `id`: names the deck, so a press on an older deck can be told apart.
- `title`: what the questions are about.
- `decisions[]`: `{ id, question, context, recommended, options }`. `context` is one or two sentences on what the choice changes. `recommended` is the id of the agent's pick, or `null`.
- `options[]`: `{ id, label, summary, effort, pros, cons }`. `effort` is 1 to 3. Keep `pros` and `cons` to a short phrase each, two or three of each.

Each question starts on the agent's pick, so the user who agrees sends the deck in a few presses. Put the question that matters most first, since the first card is what shows above the Inbox's fold.

## Presses

| Action | Value | Do |
|--------|-------|----|
| `decide` | `{"deck":"<id>","picks":{"<decision id>":"<option id>" or null}}` | Record each pick where the questions live, such as the plan or design doc, and carry on with the work they unblock |

A `null` pick was left open: keep the question open and name it in the reply. A pick that differs from the agent's is the user's call; act on it, and raise a concern in words only when it breaks something the session knows.
