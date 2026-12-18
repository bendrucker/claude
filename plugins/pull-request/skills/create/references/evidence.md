# Evidence Examples

Find the kind of change below and write its evidence the way the example does. Each example shows the layout and the figures to include. Take every figure, path, and line from this session or from what the user reported.

## Screen Change

A change someone sees in an app or page shows screenshots, before and after, at the size where the change shows. A change in motion, such as a drag, a transition, or a loading state, shows a screencast.

> | Before | After |
> | --- | --- |
> | ![before](tmp/picker-before.png) | ![after](tmp/picker-after.png) |
>
> At 390 px wide the date picker opened off screen. It now opens below the field.

## Performance

A change that makes something faster, smaller, or cheaper shows a table with the base, the branch, and the change as a percentage. Name how it was measured: the machine, the input, and how many interleaved runs each figure pools.

> Median of 20 interleaved runs on the same machine, `main` against this branch:
>
> | Measure | Base | Branch | Change |
> | --- | --- | --- | --- |
> | Cold start | 1.84 s | 1.21 s | −34% |
> | Peak memory | 530 MB | 385 MB | −27% |

Token and context costs are performance too: first-request input tokens, base against branch, with the change as a percentage.

## Prompt, Skill, or Model

A change to what a model reads shows eval scores against the base, with the change as a percentage and each run linked. Group rows by what the change targets, and keep the rows it could have broken.

> | Cases | Base | Branch | Change | Runs |
> | --- | --- | --- | --- | --- |
> | Targeted | 0.71 | 0.89 | +25% | [base](https://example.com/runs/1), [branch](https://example.com/runs/2) |
> | Everything else | 0.86 | 0.87 | +1% | same runs |

A hill climb's PR follows the `evals:hill-climb` skill's PR body layout instead.

## Bug Fix

A bug fix links where the failure happened: the issue, the crash report, the failing CI run, or the log line. Then it shows the repro failing before the change and passing after.

> Fixes the crash in [#318](https://example.com/issues/318) when an import file ends without a newline.
>
> ```
> $ importer sample.csv   # main
> panic: index out of range [3] with length 3
> $ importer sample.csv   # this branch
> imported 3 rows
> ```

## Configuration or Infrastructure

A config, limit, route, or permission change shows an observation of the real system: a query, a log count, an incident, or the plan for the resources it touches. A count over time goes in a table.

> | Day | Failed sign-ins before | Failed sign-ins after |
> | --- | --- | --- |
> | Mon | 212 | 3 |
> | Tue | 198 | 1 |

## Data Change

A migration, backfill, or rewrite shows counts or a sample query, before and after.

> | Table | Rows before | Rows after |
> | --- | --- | --- |
> | `orders` | 1,204,331 | 1,204,331 |
> | `orders_archive` | 0 | 88,912 |

## Command Output

A change to what a CLI prints shows the command and its output, before and after, in fenced blocks.

## Nothing to Show

A docs edit, a rename, or a refactor with no behavior change has no evidence. Leave it out of the body.
