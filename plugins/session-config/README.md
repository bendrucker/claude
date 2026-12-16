# Session Config

Shows the context dial, the session's model, and its effort when that differs from the default, in the prompt footer, and hides the agent list under it.

## Contents

- **Mod**: [`hooks/hooks.json`](hooks/hooks.json) loads [`register.tsx`](mod/register.tsx), which rewrites the `PromptHint` and `SessionMode` lines and hides each `AgentRow`

## Mod Setup

The hint line drops `(shift+tab to cycle)`, `← for agents`, and `esc to interrupt`, and shortens `↓ to manage` to an `↓` after the task count, as in `1 shell ↓`. All are matched exactly, so reworded engine text falls through unchanged. The label goes after the live parts that remain, such as `1 shell ↓`: the model family, then the effort level when it is not `high`, as in `opus`, `sonnet`, or `sonnet · low`. Claude Code draws a ` ·` after the permission-mode pill even for an empty hint, and the label fills it.

Effort comes from the last main-loop `turn.step`. The label shows only the model until the first turn. A numeric (token budget) effort adds nothing. The label keeps to one row: at a narrow width the level drops first, then the family. The context dial is a Nerd Font circle that fills in eighths, green under 40%, yellow under 65%, orange under 80%, then red, and a step redder once the context passes 200k tokens. It leads the label wherever the label is drawn, and is the only thing at the right below 60 columns. The `plainTerminals` option lists `TERM_PROGRAM` values whose font lacks the Nerd Font glyphs, and those terminals show the dial as its percentage, as in `30%`, in the same color. The desktop, mobile, and IDE apps show the model and context in their own controls, so there the mod only drops the key help from the hint. The agent list under the prompt repeats the hint's task counts, so every row is hidden. `↓` still opens the tasks dialog.

The mod depends on the [`mod-events`](../mod-events) plugin, which records a `session.start` heartbeat and a `config.change` event with the new label.
