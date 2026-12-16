#!/usr/bin/env bun

import { z } from "zod";
import { resultPath } from "../../../../../packages/evals/layout";
import { Case as RunnerCase, Result as RunnerResult } from "../../../../../packages/evals/result";
import type { Grader } from "../../../../../packages/evals/result";

const CaseGrader = z.looseObject({
  name: z.string(),
  type: z.string(),
  config: z.looseObject({ pattern: z.string().optional(), arm: z.string().optional() }).default({}),
});
export const Case = RunnerCase.extend({
  graders: z.array(CaseGrader).default([]),
  aggregates: z.looseObject({}).default({}),
});
export const Result = RunnerResult.extend({
  cases: z.array(Case),
  aggregates: z.looseObject({}).default({}),
});
export type Case = z.output<typeof Case>;
export type Result = z.output<typeof Result>;

/** Graders that check the skill's own conventions, kept as verdicts but left out of the score. */
export const POLICY = new Set(["old-kept", "compared-both"]);

/** Names of a case's with-only indicators, such as `skill-fired`, reported as a trigger rate. */
export const indicators = (c: Case): Set<string> =>
  new Set(c.graders.filter((g) => g.config.arm === "with-only").map((g) => g.name));

/** Keeps policy and indicator verdicts but leaves them out of the score. */
export const unscore = (graders: Grader[], names: Set<string>): Grader[] =>
  graders.map((g) => (POLICY.has(g.name) || names.has(g.name) ? { ...g, scored: false } : g));

/** The weighted pass rate of a run's scored graders, or null when none are scored. */
export function runScore(graders: Grader[]): number | null {
  const scored = graders.filter((g) => g.scored);
  const total = scored.reduce((sum, g) => sum + g.weight, 0);
  return total > 0 ? scored.reduce((sum, g) => sum + (g.passed ? g.weight : 0), 0) / total : null;
}

const mean = (xs: number[]) => (xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * Rebuilds the case and suite aggregates from the scored graders. A case with no scored grader
 * on an arm, such as a trigger probe, drops out of the delta.
 */
export function reaggregate(result: Result): Result {
  const cases = result.cases.map((c) => {
    const names = indicators(c);
    const arms = Object.fromEntries(
      Object.entries(c.arms).map(([arm, runs]) => [
        arm,
        runs.map((run) => ({ ...run, score: runScore(run.graders) })),
      ]),
    );
    const armMean = (arm: string) => mean(arms[arm]?.flatMap((r) => r.score ?? []) ?? []);
    const withScore = armMean("with");
    const without = armMean("without");
    const delta = withScore === null || without === null ? null : withScore - without;
    const fired = (arms.with ?? []).map((r) =>
      r.graders.filter((g) => names.has(g.name)).every((g) => g.passed),
    );
    const triggerRate = names.size > 0 ? mean(fired.map(Number)) : null;
    return {
      ...c,
      arms,
      aggregates: { ...c.aggregates, score: withScore, scoreWithout: without, delta, triggerRate },
    };
  });
  const scores = cases.flatMap((c) => c.aggregates.score ?? []);
  const deltas = cases.flatMap((c) => c.aggregates.delta ?? []);
  return {
    ...result,
    cases,
    aggregates: { ...result.aggregates, overallScore: mean(scores), meanDelta: mean(deltas) },
  };
}

function rescoreCase(c: Case): Case {
  const names = indicators(c);
  return {
    ...c,
    arms: Object.fromEntries(
      Object.entries(c.arms).map(([arm, runs]) => [
        arm,
        runs.map((run) => ({ ...run, graders: unscore(run.graders, names) })),
      ]),
    ),
  };
}

if (import.meta.main) {
  const [output] = process.argv.slice(2);
  if (output === undefined) {
    throw new Error("usage: score.ts <results dir>");
  }
  const path = resultPath(output);
  const result = Result.parse(await Bun.file(path).json());
  const cases = result.cases.map(rescoreCase);
  await Bun.write(path, JSON.stringify(reaggregate({ ...result, cases }), null, 2));
}
