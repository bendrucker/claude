# Greptile

Run [Greptile](https://www.greptile.com) reviews within a fixed credit budget.

## Contents

- **Skill**: [`review`](skills/review) decides whether a diff earns a review, prices it, runs it locally or requests it on a pull request, and reads the result.
- **Script**: [`credits.ts`](scripts/credits.ts) tracks the credits left, which Greptile has no endpoint for.

## Tests

```
bun test plugins/greptile
```

`scripts/credits.integration.ts` reads the signed-in account through the Greptile CLI, for free.
