# Climb Monitor

A view of an eval hill-climb: each candidate's score with its interval against the base it was read against, the grader rows of the candidate that waits on a verdict, the spend against the cap, and the earlier verdicts. It fits a climb run with the `evals:hill-climb` skill, whose climb log holds most of the fields.

## Build

```sh
mkdir -p tmp/views/climb
cp <skill-dir>/assets/climb.html tmp/views/climb/view.html
bun <skill-dir>/scripts/embed.ts tmp/views/climb/view.html tmp/views/climb/data.json
```

Write a `gen.ts` that reads the climb log and the result files its columns pool, per [Files](../SKILL.md#files). [`assets/examples/climb.json`](../assets/examples/climb.json) is a filled example.

| Field | From |
|-------|------|
| `target`, `metric`, `cases`, `runsPerCase` | The log's Setup and Columns |
| `spend.used`, `spend.cap` | The log's Spend total and the Setup's cap, in dollars |
| `candidates[].n`, `hypothesis`, `verdict` | Each Candidate section. `verdict` is `accept`, `reject`, `stall`, or `null` for the one waiting on the user |
| `candidates[].rate`, `lo`, `hi` | The candidate column's pooled pass rate and its interval |
| `candidates[].base` | `{ rate, lo, hi }` of the column the candidate was read against |
| `candidates[].graders` | On the waiting candidate only: `{ name, role, base, cand, significant }` per target and guard grader, `role` being `target` or `guard` and `significant` whether the difference beat noise |
| `candidates[].tokens` | `{ before, after }`, when the log records them |

## Presses

| Action | Value | Do |
|--------|-------|----|
| `accept` | `{"candidate":6}` | Accept per the hill-climb skill, which opens the PR after its review agent |
| `reject` | `{"candidate":6}` | Record the verdict in the log and start the next candidate |
| `rerun` | `{"candidate":6,"runs":12}` | Add runs to both columns at that count per case, then post the next view |
| `steer` | `{"candidate":"6","note":"…"}` | Take the note as the user's direction for the next candidate's hypothesis |

The page names a candidate by number only. Check that the candidate still waits on a verdict before acting, and when another verdict landed since the page was drawn, say so in the next view's opening line.
