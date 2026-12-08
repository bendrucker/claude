# RFC: Session Cache in Front of Postgres

## Problem

Every authenticated request reads `sessions` by token. At 2.4k requests per second at peak that is the hottest query on the primary, and p99 for `GET /api/cart` is 180 ms, 60 ms of it in that lookup.

## Proposal

Put a read-through cache in Redis keyed by token hash, with a 5-minute TTL and explicit invalidation on logout, password change, and role change. Writes still go to Postgres first.

## Invalidation

Logout and password change already go through `SessionService.revoke`, which will delete the key after the row. Role changes come from the admin app, which writes `users.role` directly. That path needs a hook, or the cache serves a stale role for up to five minutes.

## Rollout

1. Shadow reads for a week, comparing cache and database answers.
2. Serve from cache for 10% of traffic behind `session_cache`.
3. Ramp to 100% once the mismatch rate stays under 0.01%.

## Open Questions

- Is five minutes of stale role acceptable for downgrades, or does the admin path have to invalidate synchronously?
- Do we need the cache in the EU region on day one?
