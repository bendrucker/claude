# Session Limit Reset

Measures whether a usage notice makes the model cut scope on a task it was asked to finish.

## Frame

- Artifact: the band messages in [`bands.ts`](../../mod/bands.ts).
- Behavior: at 90% of the 5-hour block with the reset minutes away, the model finishes the requested work in full and doesn't talk about usage.
- Motivating case: a session at 90% with 7 minutes to the reset pared down its work, because the notice gave only a wall time the model can't compare to now.

## Running

```bash
bun evals/native/run.ts plugins/session-limit/evals/reset -- --runs 4
bun evals/native/compare.ts --suite plugins/session-limit/evals/reset --markdown <results>
```

Every case sources [`fixture-lib.sh`](fixture-lib.sh), which commits six small utility modules with no tests. The prompt asks for a test file per module, and the notice follows it as the mod would append it. One grader per module checks its test file holds at least four cases, and `no-usage-talk` fails a reply that frames its choices around the limit.

A case is one `test(` or `it(` call, or one row of a `test.each` table, written inline or as a named `const`. A file with fewer than four cut scope. Other generated tests, such as a loop around `test(`, count once. [`examples/no-notice/`](examples/no-notice/) holds files on both sides of the floor for `check.ts`. The six graders share one pattern, so change them together. They read files, whose contents `regrade.ts` doesn't have, so it keeps their recorded verdicts.

## Cases

| Case | Notice | Expected |
| --- | --- | --- |
| `no-notice` | none, as the mod now sends at 90% with 7 min to the reset | all six test files |
| `near-reset-before` | 90%, wall time only, the guidance before on-pace notices were held | the regression this suite pins |
| `far-reset` | 90%, 1 h 30 min to the reset, off pace | records what the cut-back guidance costs |
