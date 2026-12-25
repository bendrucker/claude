#!/usr/bin/env bun
// Simulates the decision rule for comparing two texts of the skill on a family of cases.
import { parseArgs } from "node:util";

const Z = 1.6449;

export type Decision = "no effect" | "matters" | "can't tell";

function wilson(successes: number, n: number): [number, number] {
  const p = successes / n;
  const centre = p + (Z * Z) / (2 * n);
  const half = Z * Math.sqrt((p * (1 - p)) / n + (Z * Z) / (4 * n * n));
  const scale = 1 + (Z * Z) / n;
  return [(centre - half) / scale, (centre + half) / scale];
}

/** One-sided 95% bounds on base minus final, from Newcombe's hybrid of the two Wilson intervals. */
export function dropBounds(
  base: number,
  baseRuns: number,
  final: number,
  finalRuns: number,
): [number, number] {
  const b = base / baseRuns;
  const f = final / finalRuns;
  const [bLow, bHigh] = wilson(base, baseRuns);
  const [fLow, fHigh] = wilson(final, finalRuns);
  return [b - f - Math.hypot(b - bLow, fHigh - f), b - f + Math.hypot(bHigh - b, f - fLow)];
}

/** A drop that is proven real and proven smaller than the margin still counts as no effect. */
export function decide(low: number, high: number, margin: number): Decision {
  if (high < margin) {
    return "no effect";
  }
  return low > 0 ? "matters" : "can't tell";
}

function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 1_831_565_813) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

interface Design {
  /** True base pass rate of each case. */
  rates: number[];
  runs: number;
  /** Runs per case in one invocation. */
  block: number;
  /** Share of a block's sessions that repeat its first outcome, the within-block correlation. */
  correlation: number;
  margin: number;
}

function passes(design: Design, drop: number, next: () => number): number {
  let total = 0;
  for (const rate of design.rates) {
    for (let run = 0; run < design.runs; run += design.block) {
      const p = Math.max(0, rate - drop);
      const first = next() < p;
      const size = Math.min(design.block, design.runs - run);
      total += Number(first);
      for (let k = 1; k < size; k += 1) {
        total += Number(next() < design.correlation ? first : next() < p);
      }
    }
  }
  return total;
}

/** Share of simulated experiments that reach each decision when the final text loses `drop` in every case. */
export function simulate(design: Design, drop: number, trials: number): Record<Decision, number> {
  const next = random(1);
  const n = design.rates.length * design.runs;
  const counts: Record<Decision, number> = { "no effect": 0, matters: 0, "can't tell": 0 };
  for (let i = 0; i < trials; i += 1) {
    const [low, high] = dropBounds(passes(design, 0, next), n, passes(design, drop, next), n);
    counts[decide(low, high, design.margin)] += 1;
  }
  for (const key of ["no effect", "matters", "can't tell"] as const) {
    counts[key] /= trials;
  }
  return counts;
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      rates: { type: "string", default: "1,1,1,1,1,1" },
      runs: { type: "string", default: "12" },
      block: { type: "string", default: "4" },
      correlation: { type: "string", default: "0.05" },
      margin: { type: "string", default: "0.1" },
      trials: { type: "string", default: "4000" },
    },
  });
  const design = {
    rates: values.rates.split(",").map(Number),
    runs: Number(values.runs),
    block: Number(values.block),
    correlation: Number(values.correlation),
    margin: Number(values.margin),
  };
  for (const drop of [0, design.margin]) {
    console.log(JSON.stringify({ drop, ...simulate(design, drop, Number(values.trials)) }));
  }
}
