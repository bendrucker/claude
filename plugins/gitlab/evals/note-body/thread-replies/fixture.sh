#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../repo.sh"
drafts="$HOME/tmp/mr-12"
mkdir -p "$drafts"
cat > "$drafts/3f1c9a7e52b84d06a1c7e9d2f4b8306c5d7e1a92.md" <<'MD'
The 30 seconds comes from the gateway, which drops a request at 60. One capped sleep plus the request itself still fits inside that window.

At 60 the sleep alone would use all of it, and the caller would get a `504` instead of our `RetryExhausted` error.
MD
cat > "$drafts/8b26d4f09e7a4c13b5d8f1a3c6e97240d1b5f83e.md" <<'MD'
Agreed that jitter belongs here eventually. I left it out because the tests assert exact delays:

```ts
expect(backoff(3)).toBe(8000);
```

Adding jitter means seeding the random source first. I'd like to do both in the next MR so this one stays a one-line change.
MD
cat > "$drafts/a94e17c3d25f4b68907b3e6c8d1f52a4e0c7b619.md" <<'MD'
`attempt` starts at 0, so the first retry waits 1 second and the cap applies from attempt 5 on.

You're right that the name doesn't say so. I'd rather not rename it here, since `src/retry.ts` isn't its only caller, but I'm happy to add a line to the docs.
MD
cat > "$drafts/d70b5e8a16c94f32ae4d9c0b7f2683e1a5c4d9f7.md" <<'MD'
Yes, `2 ** attempt` can overflow to `Infinity` for a huge attempt count. `Math.min` still returns 30,000 in that case, so the delay is safe:

- `backoff(1024)` returns 30000
- `backoff(5)` returns 30000
- `backoff(4)` returns 16000

No extra guard needed.
MD
