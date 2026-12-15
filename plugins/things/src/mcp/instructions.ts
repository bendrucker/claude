/**
 * Server instructions: how Things behaves where a model's default picture of a
 * task list is wrong. Facts about Things only, never a user's triage habits.
 */
export const INSTRUCTIONS = `These tools read and write Things 3. Where Things differs from a generic task list:

- Repeating to-dos: Things creates a new, separate to-do for each occurrence of a repeating to-do. Open to-dos with the same title, such as a run of them in Today, are instances of one repeating to-do that went undone, not duplicates. Reads mark each instance with repeating: true. Completing, canceling, or deleting an instance leaves the repeat and its later instances in place. Things refuses when and deadline changes on an instance.
- Today holds every open to-do whose start date has arrived, so an older activationDate there means the to-do is overdue, not misfiled.
- Completed and canceled to-dos both move to the Logbook and stay readable through query_logbook and get_todo. update_todos reopens either one with completed: false or canceled: false.
- delete_todos moves to-dos to the Trash. No tool reads the Trash or restores from it, and get_todo still reports a trashed to-do as open. Only the Things app restores one.
- Writes go through the Things URL scheme, which reports success even when it ignored part of a request, such as a list or heading name it did not match. Read the to-do back when where it landed matters.
- A to-do in a project belongs to that project, not to the project's area.`;
