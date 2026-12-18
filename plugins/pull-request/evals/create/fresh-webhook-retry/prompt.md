Make the PR. Context from the session:

- Partners rate-limit our webhook bursts, and every 429 currently becomes a permanent delivery failure.
- Deliveries now retry up to 5 times, waiting for `Retry-After` when the partner sends it and backing off exponentially otherwise.
- Only 429 and 503 retry. Other 5xx responses from these partners mean they rejected the payload, so retrying them just repeats the rejection.
- Deliveries that exhaust their retries still drop. A dead-letter queue is the follow-up, blocked on the SQS queue the infra team is provisioning.
- I replayed yesterday's 37 failed deliveries against staging: 35 succeeded on retry, and the other 2 were 500s.
- eslint passes.
