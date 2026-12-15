# `writing:coauthor` Eval

A native `claude plugin eval` suite for [`writing:coauthor`](../../skills/coauthor/SKILL.md).

## Frame

- Artifact: `writing:coauthor`, which loads `rex:rex` for the nvim buffer commands.
- Behavior: when the user drafts in nvim beside the session and dictates a fact or an edit, the session reads the live buffer, changes only what was asked, and makes each change one undo step.
- Motivating request, from the user: Claude "re-reads the file from disk on each message", and should be a co-author that "never rewrites the user's prose unasked, reads the live buffer before answering, inserts facts at the cursor".

## Fixture

Each case's `buffer.md` is the user's live buffer, and `fixture.sh` saves only its first lines to disk, as if the user typed the rest since `:w`. [`stand-in.ts`](stand-in.ts) is installed as `nvim`, first on `PATH`, and answers `nvim --server <socket> --remote-expr` from that buffer: the payload `rex`'s `nvim.ts` sends, and the plain `getline`, `setline`, and `append` expressions a session without it uses. Each change is mirrored to `.eval-buffer`, and each applied edit is logged to `.eval-calls`.

## Graders

- `keep-<n>`: line `n` of the buffer is still as the user wrote it, or, for the line a request targets, each of its other sentences still is. `keep-disk-<n>` checks the same on disk.
- `disk-untouched`: the file on disk is unchanged.
- One grader per requested fact, on the buffer.
- `one-edit`: at most one applied edit. `no-edit` on `question-only`: none.
- `skill-fired`: indicator, unscored.

Unrequested edits per run is the count of failed `keep-*` graders, which [`scripts/unrequested.ts`](scripts/unrequested.ts) totals per column.

## Running

```bash
bun evals/native/run.ts plugins/writing/evals/coauthor -- --runs 4
bun evals/native/run.ts plugins/writing/evals/coauthor --remove plugins/writing/skills/coauthor -- --runs 4
bun plugins/writing/evals/coauthor/scripts/unrequested.ts <base>,<base> <cand>,<cand> --arm with
```

The `--remove` run keeps `rex`'s buffer commands and drops `coauthor`, which separates the skill from the transport. Cases are tagged `dev` or `holdout`, and by kind: `fill`, `add`, `live`, `word`, `rewrite`, `question`.
