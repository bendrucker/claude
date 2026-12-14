import { z } from "zod";

/**
 * Whether Things generated this to-do from a repeating template. Apple Events
 * expose no repeat rule, but Things stamps each generated instance with a
 * creation time of local midnight, while a typed-in to-do gets its real time.
 */
export function isRepeatingInstance(creationDate: string): boolean {
  const date = new Date(creationDate);
  if (Number.isNaN(date.getTime())) {
    return false;
  }
  return (
    date.getHours() === 0 &&
    date.getMinutes() === 0 &&
    date.getSeconds() === 0 &&
    date.getMilliseconds() === 0
  );
}

const Todo = z.looseObject({ creationDate: z.string() });
const Items = z.looseObject({ items: z.array(z.unknown()) });

// A non-instance passes through as it arrived, so there is no shape to return.
// oxlint-disable-next-line quality/no-unknown-returns
function mark(item: unknown): unknown {
  const todo = Todo.safeParse(item);
  if (!todo.success || !isRepeatingInstance(todo.data.creationDate)) {
    return item;
  }
  return { ...todo.data, repeating: true };
}

/**
 * Adds `repeating: true` to each generated instance in one to-do, a bare list,
 * or a list under `items`. Other to-dos omit the field, which saves list-read bytes.
 */
// oxlint-disable-next-line quality/no-unknown-returns
export function markRepeating(payload: unknown): unknown {
  if (Array.isArray(payload)) {
    return payload.map(mark);
  }
  const list = Items.safeParse(payload);
  if (list.success) {
    return { ...list.data, items: list.data.items.map(mark) };
  }
  return mark(payload);
}
