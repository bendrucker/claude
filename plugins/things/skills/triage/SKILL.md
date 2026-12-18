---
name: things:triage
description: Triage and prioritize the Things Today list. Use when the user wants to review, prioritize, or reorder their Today list.
disable-model-invocation: true
---

# Today List Triage

Group, prioritize, defer, and reorder the Things Today list.

Every step runs through the tools of the Things MCP server, served by `thingscli mcp` inside Things.app. When those tools are absent, say so rather than falling back to the CLI scripts, which reach Things only from the machine running it.

## Query

`GetListContents` with `list: "today"`. While it returns `nextCursor`, call again with it as `cursor`.

Each item has `id`, `type`, and `attributes`: `title`, `when`, `deadline`, `tags`, `list-id`, `notes`, and `repeating-id` on a copy of a repeating to-do. Resolve `list-id` to a project or area name with `FindItems` and `ids`.

## Repeating Copies

A to-do with `repeating-id` is one copy of a repeating to-do. Open to-dos sharing a title are usually several undone copies of one repeating to-do, not duplicates.

A copy takes `when`, `completed`, and `canceled` like any to-do, and changing it leaves the repeat and its later copies alone. Changing `when`, `deadline`, or `repeat` on the repeating to-do itself, the item `repeating-id` names, changes every future copy, so never write to that id during triage.

Report overdue copies as a group, since several copies of one repeat usually mean it should be completed or canceled rather than kept.

## Grouping

Group the items by area first and tag second, for batch triage.

## Triage Questions

Per group, use `AskUserQuestion`:

- **Keep**: stays on Today for prioritization
- **Defer**: to tomorrow, next week, someday, or a specific date
- **Complete**: mark done
- **Drop**: move to Someday

## Batch Operations

One `CreateOrUpdateItems` call contains every decision, one item per to-do, each `{"type": "to-do", "operation": "update", "id": ..., "attributes": {...}}`. The call applies all of them or none.

- Defer: `when` as `tomorrow`, `someday`, `yyyy-mm-dd`, or English like `next friday`
- Complete: `completed: true`
- Drop: `when: "someday"`

Run it with `dryRun: true` first and show the user any `effects`, which name items the call would change beyond those listed.

## Ordering

Propose an order for kept items:

- Salaried and work items first
- Deadline items high priority
- Personal items toward the end

Present the proposed order and confirm it before writing.

## Reorder

`ReorderItems` with `list: "today"`, `position: "top"`, and `items` as `{"type": "to-do", "id": ...}` in confirmed top-to-bottom order. It changes only the order and leaves every `when` alone. This Evening is its own section, so reorder its items in a separate call.

## Summary

Re-run `GetListContents` with `list: "today"` once the writes return, and read the final order off that result. The proposed order describes what was asked for, and this describes what Things holds.

Report kept, deferred by date, completed, and that final Today order as a numbered list. Name any to-do whose state came back other than the decision it was given.
