#!/usr/bin/env bun
// Greptile publishes no balance endpoint, so this derives one: a balance read off the
// dashboard once, minus the `billableCredits` of every review the server lists since.

import { homedir } from "node:os";
import { join } from "node:path";
import { Command, InvalidArgumentError, Option } from "@commander-js/extra-typings";
import { z } from "zod";

const DAY = 86_400_000;

const day = (at: Date) => at.toISOString().slice(0, 10);

export const CHECKPOINT_PATH = join(homedir(), ".cache", "claude", "greptile-credits.json");

// The smallest monthly pool Greptile grants an open source repository. Popular ones get more.
export const REPO_POOL = 100;

export const TIER_COST = { BASE: 1, PLUS: 3, APEX: 10 } as const;
export const TREX_COST = 3;

export const MAX_REVIEWS_PER_DIFF = 2;

const Checkpoint = z.object({
  grant: z.number().positive(),
  grantedAt: z.iso.datetime(),
  through: z.iso.date(),
  balance: z.number().nonnegative(),
  asOf: z.iso.datetime(),
  refillDay: z.number().int().min(1).max(28).optional(),
});
export type Checkpoint = z.infer<typeof Checkpoint>;

const Review = z.object({
  repositoryId: z.string(),
  status: z.string(),
  skipReason: z.string().nullable(),
  changeType: z.string(),
  mergeRequestKey: z.string().nullable(),
  sourceBranch: z.string().nullable(),
  tier: z.string(),
  billableCredits: z.number().nullable(),
  createdAt: z.iso.datetime(),
  result: z.object({ confidenceScore: z.number().nullable() }).nullable(),
});
export type Review = z.infer<typeof Review>;

const ReviewPage = z.object({ items: z.array(Review), nextCursor: z.string().nullable() });
const Repository = z.object({ name: z.string() });
const GitHubRepo = z.object({
  private: z.boolean(),
  fork: z.boolean(),
  license: z.object({ spdx_id: z.string().nullable() }).nullable(),
});

export type Run = (argv: string[]) => Promise<string>;

const run: Run = async (argv) => {
  const proc = Bun.spawn(argv, { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) {
    throw new Error(`${argv.slice(0, 3).join(" ")} exited ${code}: ${stderr.trim()}`);
  }
  return stdout;
};

export async function listReviews(since: Date, exec: Run = run): Promise<Review[]> {
  const reviews: Review[] = [];
  let cursor: string | null = null;
  do {
    const page: string[] = cursor === null ? [] : ["--cursor", cursor];
    const argv = ["greptile", "review", "list", "--json", "--page-size", "100", ...page];
    // oxlint-disable-next-line no-await-in-loop -- each page's cursor comes from the one before.
    const { items, nextCursor } = ReviewPage.parse(JSON.parse(await exec(argv)));
    reviews.push(...items.filter((review) => Date.parse(review.createdAt) >= since.getTime()));
    const oldest = items.at(-1);
    cursor =
      oldest !== undefined && Date.parse(oldest.createdAt) >= since.getTime() ? nextCursor : null;
  } while (cursor !== null);
  return reviews;
}

export interface Repo {
  id: string;
  name: string;
  openSource: boolean;
}

// Greptile decides which repositories qualify. This is its published rule, minus the
// non-commercial test, which nothing on GitHub states.
export async function readRepo(id: string, exec: Run = run): Promise<Repo> {
  const argv = ["greptile", "settings", "repositories", "get", id, "--json"];
  const { name } = Repository.parse(JSON.parse(await exec(argv)));
  try {
    const repo = GitHubRepo.parse(JSON.parse(await exec(["gh", "api", `repos/${name}`])));
    const license = repo.license?.spdx_id ?? "NOASSERTION";
    return { id, name, openSource: !repo.private && !repo.fork && license !== "NOASSERTION" };
  } catch {
    // An unreadable repository counts against the account, which understates the balance.
    return { id, name, openSource: false };
  }
}

export function sumCredits(reviews: Review[]): number {
  return reviews.reduce((sum, review) => sum + (review.billableCredits ?? 0), 0);
}

export interface Pool {
  name: string;
  remaining: number;
  size: number;
  start: Date;
  end: Date;
  window: string;
}

/** The current period of a monthly pool. Without a refill day, the trailing 30 days. */
export function refillPeriod(refillDay: number | undefined, now: Date): { start: Date; end: Date } {
  if (refillDay === undefined) {
    return { start: new Date(now.getTime() - 30 * DAY), end: new Date(now.getTime() + 30 * DAY) };
  }
  const month = now.getUTCMonth() - (now.getUTCDate() < refillDay ? 1 : 0);
  return {
    start: new Date(Date.UTC(now.getUTCFullYear(), month, refillDay)),
    end: new Date(Date.UTC(now.getUTCFullYear(), month + 1, refillDay)),
  };
}

export function repoPool(
  repo: Repo,
  reviews: Review[],
  refillDay: number | undefined,
  now: Date,
): Pool {
  const { start, end } = refillPeriod(refillDay, now);
  const current = reviews.filter(
    (review) => review.repositoryId === repo.id && Date.parse(review.createdAt) >= start.getTime(),
  );
  const exhausted = current[0]?.skipReason === "OPEN_SOURCE_LIMIT_REACHED";
  const remaining = exhausted ? 0 : Math.max(0, REPO_POOL - sumCredits(current));
  const window = refillDay === undefined ? "over the trailing 30 days" : `until ${day(end)}`;
  return { name: `${repo.name} open source pool`, remaining, size: REPO_POOL, start, end, window };
}

export function accountPool(checkpoint: Checkpoint, reviews: Review[], repos: Repo[]): Pool {
  const free = new Set(repos.filter((repo) => repo.openSource).map((repo) => repo.id));
  const charged = reviews.filter(
    (review) => review.createdAt >= checkpoint.asOf && !free.has(review.repositoryId),
  );
  const exhausted = charged[0]?.skipReason === "CREDITS_EXHAUSTED";
  return {
    name: "account credits",
    remaining: exhausted ? 0 : Math.max(0, checkpoint.balance - sumCredits(charged)),
    size: checkpoint.grant,
    start: new Date(checkpoint.grantedAt),
    end: new Date(checkpoint.through),
    window: `until ${checkpoint.through}`,
  };
}

export type Gate = "stop" | "constrained" | "normal" | "abundant";

/** Share of the pool left over share of its period left: 1 is on pace to reach the end. */
export function paceOf(pool: Pool, now: Date): number {
  const length = pool.end.getTime() - pool.start.getTime();
  const left = Math.max(DAY, pool.end.getTime() - now.getTime());
  return pool.size === 0 ? 0 : pool.remaining / pool.size / Math.min(1, left / length);
}

export function gateOf(pool: Pool, now: Date): Gate {
  if (pool.remaining < TIER_COST.BASE) {
    return "stop";
  }
  const pace = paceOf(pool, now);
  if (pace < 0.75) {
    return "constrained";
  }
  return pace > 1.5 ? "abundant" : "normal";
}

const RISK = "risk areas (auth, permissions, sandbox config, secret handling, network egress)";
const ENTRY = "a new runtime entry point (a hook, script, server, or CLI command)";

export const GATES: Record<Gate, string> = {
  stop: "no review",
  constrained: `${RISK} only`,
  normal: `${RISK}, ${ENTRY}, or 200+ reviewable lines`,
  abundant: `${RISK}, ${ENTRY}, 100+ reviewable lines, or 5+ files`,
};

const UNREVIEWED =
  /(?:^|\/)(?:[^/]*lock[^/]*\.(?:json|ya?ml)|[^/]*\.lock|go\.sum|README\.md|CHANGELOG\.md|LICENSE)$|(?:^|\/)(?:tests?|docs|evals|fixtures?|__snapshots__|__tests__|testdata|vendor)\/|(?:\.(?:test|spec|integration)\.[jt]sx?|_test\.(?:go|py)|\.snap)$/;

export interface Size {
  lines: number;
  files: number;
}

/** Reviewable size from `git diff --numstat -z --no-renames`: tests, docs, and lockfiles excluded. */
export function measure(numstat: string): Size {
  const size: Size = { lines: 0, files: 0 };
  for (const record of numstat.split("\0")) {
    const [added, deleted, path] = record.split("\t");
    if (path === undefined || added === "-" || UNREVIEWED.test(path)) {
      continue;
    }
    size.lines += Number(added) + Number(deleted);
    size.files += 1;
  }
  return size;
}

export type ReviewTier = keyof typeof TIER_COST;

/** What a review at this tier has been charging lately, or list price with no history. */
export function reviewCost(tier: ReviewTier, reviews: Review[]): number {
  const charges = reviews
    .filter((review) => review.tier === tier && review.billableCredits !== null)
    .slice(0, 9)
    .map((review) => review.billableCredits ?? 0)
    .toSorted((a, b) => a - b);
  return charges[Math.floor(charges.length / 2)] ?? TIER_COST[tier];
}

export interface Month {
  month: string;
  credits: number;
  diffs: number;
  repeats: number;
  low: number;
  limited: number;
}

/** Per month: credits, distinct diffs, repeat reviews, first reviews at 3 or below, limit skips. */
export function summarize(reviews: Review[]): Month[] {
  const months = new Map<string, Month>();
  const seen = new Set<string>();
  for (const review of reviews.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const key = review.createdAt.slice(0, 7);
    const month = months.get(key) ?? {
      month: key,
      credits: 0,
      diffs: 0,
      repeats: 0,
      low: 0,
      limited: 0,
    };
    months.set(key, month);
    if (/LIMIT_REACHED|CREDITS_EXHAUSTED/.test(review.skipReason ?? "")) {
      month.limited += 1;
    }
    if (review.status !== "COMPLETED") {
      continue;
    }
    month.credits += review.billableCredits ?? 0;
    const diff = `${review.repositoryId} ${review.sourceBranch ?? review.mergeRequestKey}`;
    if (seen.has(diff)) {
      month.repeats += 1;
      continue;
    }
    seen.add(diff);
    month.diffs += 1;
    if ((review.result?.confidenceScore ?? 5) <= 3) {
      month.low += 1;
    }
  }
  return [...months.values()];
}

/** A later reading keeps the grant and its dates, so pace still measures the whole budget. */
export function nextCheckpoint(
  previous: Checkpoint | null,
  options: { balance: number; through?: string; refillDay?: number; newGrant?: true },
  now: Date,
): Checkpoint {
  const kept = options.newGrant === true ? null : previous;
  return Checkpoint.parse({
    grant: kept?.grant ?? options.balance,
    grantedAt: kept?.grantedAt ?? now.toISOString(),
    through: options.through ?? kept?.through ?? day(new Date(now.getTime() + 365 * DAY)),
    balance: options.balance,
    asOf: now.toISOString(),
    refillDay: options.refillDay ?? previous?.refillDay,
  });
}

async function readCheckpoint(): Promise<Checkpoint | null> {
  const file = Bun.file(CHECKPOINT_PATH);
  return (await file.exists()) ? Checkpoint.parse(await file.json()) : null;
}

async function currentRepo(): Promise<Repo | null> {
  const remote = await run(["git", "remote", "get-url", "origin"]).catch(() => "");
  if (remote.trim() === "") {
    return null;
  }
  const argv = ["greptile", "settings", "repositories", "list", "--json"];
  const found = z
    .object({ items: z.array(z.object({ id: z.string() })) })
    .parse(JSON.parse(await run([...argv, "--remote-url", remote.trim()])));
  const [match] = found.items;
  return match === undefined ? null : readRepo(match.id);
}

function describe(pool: Pool): string {
  return `${pool.name}: ${pool.remaining} of ${pool.size} left ${pool.window}`;
}

async function loadPools(now: Date) {
  const [checkpoint, repo] = await Promise.all([readCheckpoint(), currentRepo()]);
  const { start } = refillPeriod(checkpoint?.refillDay, now);
  const since =
    checkpoint === null ? start : new Date(Math.min(start.getTime(), Date.parse(checkpoint.asOf)));
  const reviews = await listReviews(since);
  const ids = new Set(reviews.filter((r) => r.billableCredits !== null).map((r) => r.repositoryId));
  const repos = await Promise.all([...ids].map((id) => readRepo(id)));
  const account = checkpoint === null ? null : accountPool(checkpoint, reviews, repos);
  const own =
    repo?.openSource === true ? repoPool(repo, reviews, checkpoint?.refillDay, now) : null;
  return { checkpoint, reviews, account, own, repo };
}

const NO_CHECKPOINT =
  "account credits: unknown until `checkpoint --balance <credits>` records the balance on Greptile's Billing page";

async function printPools(now: Date): Promise<Awaited<ReturnType<typeof loadPools>>> {
  const pools = await loadPools(now);
  if (pools.repo === null) {
    console.log("this repository: not connected to Greptile");
  }
  if (pools.own !== null) {
    console.log(`${describe(pools.own)} (a review here draws on this)`);
  }
  console.log(pools.account === null ? NO_CHECKPOINT : describe(pools.account));
  const pool = pools.own ?? pools.account;
  const gate = pool === null ? "constrained" : gateOf(pool, now);
  console.log(`gate: ${gate}, ${GATES[gate]}`);
  return pools;
}

function amount(value: string): number {
  const parsed = Number(value);
  if (value.trim() === "" || !Number.isFinite(parsed) || parsed < 0) {
    throw new InvalidArgumentError("Expected a number of credits.");
  }
  return parsed;
}

function dayOfMonth(value: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 28) {
    throw new InvalidArgumentError("Expected a day of the month from 1 to 28.");
  }
  return parsed;
}

function isoDate(value: string): string {
  if (!z.iso.date().safeParse(value).success) {
    throw new InvalidArgumentError("Expected YYYY-MM-DD.");
  }
  return value;
}

export const program = new Command("credits")
  .description("Track Greptile credits, estimate a review's cost, and name the gate it must clear.")
  .action(async () => {
    await printPools(new Date());
  });

program
  .command("estimate")
  .description("size the current branch's diff and price a review of it")
  .option("-b, --base <ref>", "diff base", "origin/HEAD")
  .addOption(
    new Option("--tier <tier>", "review tier").choices(["BASE", "PLUS", "APEX"]).default("BASE"),
  )
  .option("--trex", "include a TREX run")
  .action(async (options) => {
    const argv = ["git", "diff", "--numstat", "-z", "--no-renames", `${options.base}...HEAD`];
    const size = measure(await run(argv));
    const { reviews } = await printPools(new Date());
    const each = reviewCost(options.tier, reviews) + (options.trex === true ? TREX_COST : 0);
    console.log(`this diff: ${size.lines} reviewable lines in ${size.files} files`);
    console.log(
      `cost: ${each} for one ${options.tier} review, ${each * MAX_REVIEWS_PER_DIFF} if it scores 3 or below and earns a second`,
    );
  });

program
  .command("history")
  .description("reviews and credits by month, from the server's own record")
  .option("--since <date>", "first day to include", isoDate, "2026-08-01")
  .action(async (options) => {
    for (const month of summarize(await listReviews(new Date(options.since)))) {
      console.log(
        `${month.month}: ${month.credits} credits, ${month.diffs} diffs, ${month.repeats} repeat reviews, ${month.low} first scores of 3 or below, ${month.limited} skipped at a limit`,
      );
    }
  });

program
  .command("checkpoint")
  .description("record the balance shown on Greptile's Billing page")
  .requiredOption("--balance <credits>", "credits shown now", amount)
  .option("--through <date>", "day the credits must last to, a year out unless set before", isoDate)
  .option("--new-grant", "restart the budget from this balance after a top-up or a new grant")
  .option("--refill-day <day>", "day of the month open source pools refill", dayOfMonth)
  .action(async (options) => {
    const now = new Date();
    const before = await loadPools(now);
    if (before.account !== null) {
      const drift = before.account.remaining - options.balance;
      console.log(`ledger expected ${before.account.remaining}, a drift of ${drift}`);
    }
    const checkpoint = nextCheckpoint(before.checkpoint, options, now);
    await Bun.write(CHECKPOINT_PATH, `${JSON.stringify(checkpoint, null, 2)}\n`);
    console.log(`recorded ${checkpoint.balance} credits to last through ${checkpoint.through}`);
  });

if (import.meta.main) {
  await program.parseAsync();
}
