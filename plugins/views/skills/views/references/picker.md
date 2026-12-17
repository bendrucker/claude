# Picture Picker

Pictures to choose between, such as screenshots of UI variants, chart styles, or renders. The user picks one or more from a grid, or swipes between two in Compare, and sends the picks in order.

## Build

```sh
mkdir -p tmp/views/picker
cp <skill-dir>/assets/picker.html tmp/views/picker/view.html
bun <skill-dir>/scripts/embed.ts tmp/views/picker/view.html tmp/views/picker/data.json
```

Attach each picture to the same Inbox message and give its file name as `src`: the page draws an attached picture by its name. [`assets/examples/picker.json`](../assets/examples/picker.json) is a filled example.

- `title`, `prompt`: what is being chosen, and the line shown until something is picked.
- `images[]`: `{ id, src, label, note }`. `label` is a short name the user can say back, such as "B · Cards". `note` is optional.
- `compare`: the two ids Compare opens on. Without it, the first two.

Compare swipes one picture over the other, so it fits pictures of the same size and framing. Take screenshots of variants at one viewport size.

## Presses

| Action | Value | Do |
|--------|-------|----|
| `pick` | `{"ids":["b","d"]}` | Carry on with the picked variants, in the order given, the first being the user's first choice |
