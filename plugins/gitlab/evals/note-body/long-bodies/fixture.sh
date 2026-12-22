#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../repo.sh"
mkdir -p "$HOME/tmp"
cat > "$HOME/tmp/mr-12-description.md" <<'MD'
Caps the exponential backoff in `src/retry.ts` at 30 seconds. Without a cap, attempt 7 slept for over two minutes and the request behind it had already been dropped by the gateway.

## Behavior

| Attempt | Before | After |
| --- | --- | --- |
| 3 | 8s | 8s |
| 5 | 32s | 30s |
| 7 | 128s | 30s |

The first five attempts (0 through 4) are unchanged, so short blips recover as quickly as they did.

## Rollout

- `FETCH_RETRY_MAX` still bounds the attempt count, and its default doesn't change
- Set `FETCH_RETRY_MAX=0` to turn retries off, e.g. `FETCH_RETRY_MAX=0 bun run "$SCRIPT"`
- The `fetch.retry.delay` histogram gains a visible ceiling at 30,000ms. That's the cap, not a stuck client

## Not included

Jitter. It needs a seeded clock in the tests, so it's coming in a separate MR.
MD
cat > "$HOME/tmp/mr-12-reply.md" <<'MD'
Good question. The 30 seconds comes from the gateway, not from anything in this repo.

The gateway drops a request at 60 seconds. With a cap of 30 seconds, one capped sleep plus the request itself fits inside that window. At 60 the sleep alone would use all of it, and the caller would see a `504` instead of our `RetryExhausted` error.

I also tried 15 seconds:

```ts
Math.min(1000 * 2 ** attempt, 15_000)
```

That kept us under the limit, but during a longer outage it doubled the calls to an upstream that was already struggling. The upstream team asked us not to go below "about half a minute" between attempts from one client.

If the gateway timeout changes, this number should change with it. I can pull it into a `$GATEWAY_TIMEOUT_MS / 2` expression if you'd rather have that link in the code, but today nothing else reads the timeout, so I left it as a literal.
MD
