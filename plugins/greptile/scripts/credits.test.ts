import { expect, test } from "bun:test";
import {
  accountPool,
  gateOf,
  listReviews,
  measure,
  nextCheckpoint,
  readRepo,
  refillPeriod,
  repoPool,
  reviewCost,
  summarize,
} from "./credits";
import type { Checkpoint, Gate, Pool, Repo, Review } from "./credits";

const NOW = new Date("2026-03-16T00:00:00Z");

function makeReview(overrides: Partial<Review> = {}): Review {
  return {
    repositoryId: "1",
    status: "COMPLETED",
    skipReason: null,
    changeType: "MERGE_REQUEST",
    mergeRequestKey: "7",
    sourceBranch: "topic",
    tier: "BASE",
    billableCredits: 1,
    createdAt: "2026-03-10T00:00:00.000Z",
    result: { confidenceScore: 5 },
    ...overrides,
  };
}

const open: Repo = { id: "1", name: "acme/open", openSource: true };
const closed: Repo = { id: "2", name: "acme/closed", openSource: false };

const checkpoint: Checkpoint = {
  grant: 100,
  grantedAt: "2026-01-01T00:00:00.000Z",
  through: "2027-01-01",
  balance: 80,
  asOf: "2026-03-01T00:00:00.000Z",
};

test("pages until a review predates the window", async () => {
  const pages: Record<string, { items: Review[]; nextCursor: string | null }> = {
    first: { items: [makeReview()], nextCursor: "second" },
    second: {
      items: [makeReview(), makeReview({ createdAt: "2026-02-01T00:00:00.000Z" })],
      nextCursor: "third",
    },
  };
  const cursors: string[] = [];
  const reviews = await listReviews(new Date("2026-03-01"), (argv) => {
    const at = argv.indexOf("--cursor");
    const cursor = at === -1 ? "first" : (argv[at + 1] ?? "");
    cursors.push(cursor);
    return Promise.resolve(JSON.stringify(pages[cursor]));
  });
  expect(reviews).toHaveLength(2);
  expect(cursors).toEqual(["first", "second"]);
});

test.each<{ name: string; github: object | null; openSource: boolean }>([
  {
    name: "public and licensed",
    github: { private: false, fork: false, license: { spdx_id: "MIT" } },
    openSource: true,
  },
  {
    name: "private",
    github: { private: true, fork: false, license: { spdx_id: "MIT" } },
    openSource: false,
  },
  {
    name: "fork",
    github: { private: false, fork: true, license: { spdx_id: "MIT" } },
    openSource: false,
  },
  { name: "no license", github: { private: false, fork: false, license: null }, openSource: false },
  {
    name: "unrecognized license",
    github: { private: false, fork: false, license: { spdx_id: "NOASSERTION" } },
    openSource: false,
  },
  { name: "unreadable", github: null, openSource: false },
])("classifies a $name repository", async ({ github, openSource }) => {
  const repo = await readRepo("1", ([command]) => {
    if (command === "greptile") {
      return Promise.resolve(JSON.stringify({ name: "acme/repo" }));
    }
    return github === null
      ? Promise.reject(new Error("HTTP 404"))
      : Promise.resolve(JSON.stringify(github));
  });
  expect(repo).toEqual({ id: "1", name: "acme/repo", openSource });
});

test("the account pays only for repositories outside the open source plan, since the checkpoint", () => {
  const reviews = [
    makeReview({ repositoryId: closed.id, billableCredits: 3 }),
    makeReview({ repositoryId: closed.id, billableCredits: null, status: "SKIPPED" }),
    makeReview({ repositoryId: closed.id, createdAt: "2026-02-20T00:00:00.000Z" }),
    makeReview({ repositoryId: open.id }),
  ];
  expect(accountPool(checkpoint, reviews, [open, closed]).remaining).toBe(77);
});

test("an exhausted account has nothing left whatever the ledger says", () => {
  const skipped = makeReview({
    repositoryId: closed.id,
    status: "SKIPPED",
    skipReason: "CREDITS_EXHAUSTED",
    billableCredits: null,
  });
  expect(accountPool(checkpoint, [skipped], [closed]).remaining).toBe(0);
});

test.each<{ refillDay: number; start: string; end: string }>([
  { refillDay: 16, start: "2026-03-16", end: "2026-04-16" },
  { refillDay: 17, start: "2026-02-17", end: "2026-03-17" },
])("a pool refilling on day $refillDay runs from $start", ({ refillDay, start, end }) => {
  expect(refillPeriod(refillDay, NOW)).toEqual({ start: new Date(start), end: new Date(end) });
});

test("a period that began last year", () => {
  expect(refillPeriod(20, new Date("2027-01-05")).start).toEqual(new Date("2026-12-20"));
});

test("a repository's pool counts its own reviews since the refill", () => {
  const reviews = [
    makeReview(),
    makeReview({ repositoryId: closed.id }),
    makeReview({ createdAt: "2026-02-20T00:00:00.000Z" }),
  ];
  expect(repoPool(open, reviews, 1, NOW).remaining).toBe(99);
});

test("a limit skip empties the pool whatever the sum says", () => {
  const skipped = makeReview({
    status: "SKIPPED",
    skipReason: "OPEN_SOURCE_LIMIT_REACHED",
    billableCredits: null,
  });
  expect(repoPool(open, [skipped, makeReview()], 1, NOW).remaining).toBe(0);
});

test.each<{ remaining: number; end: string; gate: Gate }>([
  { remaining: 0, end: "2026-04-01", gate: "stop" },
  { remaining: 30, end: "2026-04-01", gate: "constrained" },
  { remaining: 50, end: "2026-04-01", gate: "normal" },
  { remaining: 90, end: "2026-04-01", gate: "abundant" },
  { remaining: 10, end: "2026-03-17", gate: "abundant" },
])("$remaining of 100 left with an end of $end is $gate", ({ remaining, end, gate }) => {
  const pool: Pool = {
    name: "pool",
    remaining,
    size: 100,
    start: new Date("2026-03-01"),
    end: new Date(end),
    window: "",
  };
  expect(gateOf(pool, NOW)).toBe(gate);
});

test("a second reading keeps the grant that pace is measured against", () => {
  expect(nextCheckpoint(checkpoint, { balance: 60 }, NOW)).toEqual({
    ...checkpoint,
    balance: 60,
    asOf: NOW.toISOString(),
  });
});

test("a new grant restarts the budget and keeps the refill day", () => {
  const previous = { ...checkpoint, refillDay: 6 };
  expect(nextCheckpoint(previous, { balance: 50, newGrant: true }, NOW)).toEqual({
    grant: 50,
    grantedAt: NOW.toISOString(),
    through: "2027-03-16",
    balance: 50,
    asOf: NOW.toISOString(),
    refillDay: 6,
  });
});

test("measures reviewable files, counting skills and skipping tests, docs, and lockfiles", () => {
  const numstat = [
    "10\t5\tsrc/app.ts",
    "20\t0\tplugins/x/skills/y/SKILL.md",
    "300\t0\tsrc/app.test.ts",
    "40\t0\tdocs/guide.md",
    "9\t9\tREADME.md",
    "900\t2\tbun.lock",
    "900\t2\tpackage-lock.json",
    "-\t-\tlogo.png",
    "3\t0\tsrc/block.ts",
    "",
  ].join("\0");
  expect(measure(numstat)).toEqual({ lines: 38, files: 3 });
});

test.each<{ name: string; charges: number[]; cost: number }>([
  { name: "list price without history", charges: [], cost: 1 },
  { name: "the recent median once a discount applies", charges: [0.2, 0.2, 0.2, 1, 1], cost: 0.2 },
])("prices at $name", ({ charges, cost }) => {
  const reviews = charges.map((billableCredits) => makeReview({ billableCredits }));
  expect(reviewCost("BASE", reviews)).toBe(cost);
});

test("counts a second review of a branch as a repeat, across the CLI and the pull request", () => {
  const reviews = [
    makeReview({
      skipReason: "OPEN_SOURCE_LIMIT_REACHED",
      status: "SKIPPED",
      billableCredits: null,
    }),
    makeReview({ createdAt: "2026-03-12T00:00:00.000Z" }),
    makeReview({
      changeType: "DIFF",
      mergeRequestKey: null,
      result: { confidenceScore: 2 },
    }),
  ];
  expect(summarize(reviews)).toEqual([
    { month: "2026-03", credits: 2, diffs: 1, repeats: 1, low: 1, limited: 1 },
  ]);
});
