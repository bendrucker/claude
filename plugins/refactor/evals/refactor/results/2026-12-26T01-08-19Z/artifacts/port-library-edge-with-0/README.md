# jobs

Helpers for the batch box's cron jobs. `bin/watch.ts` waits for a service to come up before a deploy continues, and `bin/supervise.ts` wraps each nightly batch job. Both run commands through `lib/run.ts`.
