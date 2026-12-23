// Drives the signed-in Greptile CLI and gh. Every call is a free read.

import { expect, test } from "bun:test";
import { listReviews, readRepo, sumCredits } from "./greptile-credits";

// CI has no Greptile CLI or login.
test.skipIf(Bun.which("greptile") === null)(
  "the server's review list and repository lookup still parse",
  async () => {
    const reviews = await listReviews(new Date(Date.now() - 60 * 86_400_000));
    expect(reviews.length).toBeGreaterThan(0);
    expect(sumCredits(reviews)).toBeGreaterThan(0);
    const repo = await readRepo(reviews[0]?.repositoryId ?? "");
    expect(repo.name).toContain("/");
  },
  60_000,
);
