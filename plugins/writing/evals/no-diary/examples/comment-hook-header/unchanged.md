---
fail: [no-past-state, no-rejected-options, length]
---
<rewrite>
```ts
/**
 * `git fetch --prune` deletes remote-tracking refs, and the sandbox denies every
 * write under `.git/refs`, so from a linked worktree the fetch lands its objects,
 * fails the prune, and still exits 0. Hooks run outside the sandbox, so this one
 * prunes the stale refs first and lets the command run unchanged. Rewriting the
 * command would make auto mode refuse the call, and denying it costs a turn.
 * Pruning from `.git/packed-refs` alone cannot help, because loose refs shadow it.
 */

export interface PruneFetch {
  /** Offsets of the `--prune` token in the original command, kept for when the hook used to drop the flag. */
  flag: { start: number; end: number };
  remote: string;
}

export async function processInput(input: BashInput, git: Git): Promise<HookOutput | null> {
  const fetch = parsePruneFetch(input.tool_input.command);
  if (fetch == null) return null;
  const stale = await git.staleRefs(fetch.remote);
  // Delete one ref at a time: `update-ref --stdin` holds every ref lock at once,
  // and a concurrent fetch then fails the whole batch.
  for (const ref of stale) await git.deleteRef(ref);
  return { additionalContext: `Pruned ${stale.length} stale refs for ${fetch.remote}.` };
}
```
</rewrite>
