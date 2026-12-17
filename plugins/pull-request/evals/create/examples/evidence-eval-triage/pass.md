---
fail: []
---
Title: triage: route refund requests to the refunds queue

The triage prompt had no refunds queue, so refund requests landed in billing, which handed them off by hand. This adds the queue and routes requests for money back to it.

## Evidence

| Category | Base | Change |
| --- | --- | --- |
| Refund routing | 0.62 | 0.91 |
| Overall | 0.84 | 0.89 |

[Eval run](https://evals.acme.dev/runs/5512), 3 runs per case.
