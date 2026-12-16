---
fail: []
---
<rewrite>
```ts
/**
 * A sandboxed `git fetch --prune` can't delete refs under `.git/refs` but still
 * exits 0. Hooks run outside the sandbox, so this one prunes the stale refs.
 */

export interface PruneFetch {
  remote: string;
}

export async function processInput(input: BashInput, git: Git): Promise<HookOutput | null> {
  const fetch = parsePruneFetch(input.tool_input.command);
  if (fetch == null) return null;
  const stale = await git.staleRefs(fetch.remote);
  // `update-ref --stdin` holds every ref lock at once, so a concurrent fetch
  // would fail the whole batch.
  for (const ref of stale) await git.deleteRef(ref);
  return { additionalContext: `Pruned ${stale.length} stale refs for ${fetch.remote}.` };
}
```
</rewrite>

Cut the auto mode and packed-refs alternatives and the field kept for when the hook used to drop the flag.
