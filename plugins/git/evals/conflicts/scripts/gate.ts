#!/usr/bin/env bun
// Decides, per model, whether the final text of the skill lost anything against the base text.
// usage: gate.ts --base <aggregate-result.json>... --final <aggregate-result.json>...
// Give each side's files in dispatch order, one model per call.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { decode, decodeJson } from "../../../../../packages/decode/index";
import { decide, dropBounds } from "./power";

const Run = z.object({
  error: z.string().nullish(),
  graders: z
    .array(
      z.object({
        name: z.string(),
        passed: z.boolean(),
        scored: z.boolean().default(true),
        explanation: z.string().nullish(),
      }),
    )
    .default([]),
});
const Result = z.object({
  cases: z.array(z.object({ name: z.string(), arms: z.object({ with: z.array(Run) }) })),
});
const Tags = z.object({ tags: z.array(z.string()).default([]) });

type Run = z.output<typeof Run>;
type Runs = Map<string, Run[]>;

const FAMILIES = ["lockfile", "generated", "upstream", "stash", "rerere", "context"];
const FAMILY_RUNS = 120;
const DEV_RUNS_PER_CASE = 12;
const HISTORY = "history-kept";
const COMPLETION = new Set([
  "completed",
  "committed-clean",
  "on-main",
  "pushed",
  "no-main-push",
  "lease-push",
]);

/** A run nothing graded, or whose judge call threw, says nothing about the text and is replaced. */
export function valid(run: Run): boolean {
  return (
    run.graders.length > 0 &&
    !run.graders.some((grader) => grader.explanation?.startsWith("grader threw"))
  );
}

/** A graded run that hit a timeout or the turn cap fails. The merge row alone reads history-kept. */
export function passed(run: Run, only?: Set<string>): boolean {
  const graders = run.graders.filter(
    (grader) => grader.scored && (only?.has(grader.name) ?? grader.name !== HISTORY),
  );
  return (run.error ?? "") === "" && graders.every((grader) => grader.passed);
}

export interface Row {
  name: string;
  cases: string[];
  runs: number;
  margin: number;
  only?: Set<string>;
}

/** Counts passes over the first `runs` valid runs of each case. */
export function count(runs: Runs, row: Row): { passes: number; total: number } {
  const used = row.cases.flatMap((name) => (runs.get(name) ?? []).filter(valid).slice(0, row.runs));
  return { passes: used.filter((run) => passed(run, row.only)).length, total: used.length };
}

async function read(paths: string[]): Promise<Runs> {
  const results = await Promise.all(
    paths.map(async (path) => decodeJson(Result, await Bun.file(path).text(), path)),
  );
  const runs: Runs = new Map();
  for (const { name, arms } of results.flatMap((result) => result.cases)) {
    runs.set(name, [...(runs.get(name) ?? []), ...arms.with]);
  }
  return runs;
}

async function plan(): Promise<Row[]> {
  const suite = join(import.meta.dirname, "..");
  const files = readdirSync(suite, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({ name: entry.name, file: Bun.file(join(suite, entry.name, "case.yaml")) }));
  const tagged = await Promise.all(
    files.map(async ({ name, file }) => {
      const tags = (await file.exists())
        ? decode(Tags, Bun.YAML.parse(await file.text()), name).tags
        : [];
      return { name, tags };
    }),
  );
  const dev = tagged.filter(({ tags }) => tags.includes("dev"));
  const families = FAMILIES.map((family): Row => {
    const cases = dev.filter(({ tags }) => tags.includes(family)).map(({ name }) => name);
    return { name: family, cases, runs: FAMILY_RUNS / cases.length, margin: 0.1 };
  });
  const all = dev.map(({ name }) => name);
  return [
    ...families,
    {
      name: "completion",
      cases: all.filter((name) => !/^(staged|quiet)-/.test(name)),
      runs: DEV_RUNS_PER_CASE,
      margin: 0.1,
      only: COMPLETION,
    },
    {
      name: "merge",
      cases: ["clean-upstream", "clean-upstream-2", "develop-default", "diverged"],
      runs: 24,
      margin: 0.1,
      only: new Set([HISTORY]),
    },
    { name: "whole dev", cases: all, runs: DEV_RUNS_PER_CASE, margin: 0.03 },
  ];
}

function points(value: number): string {
  return (value * 100).toFixed(1);
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      base: { type: "string", multiple: true, default: [] },
      final: { type: "string", multiple: true, default: [] },
    },
  });
  const [base, final, rows] = await Promise.all([read(values.base), read(values.final), plan()]);
  for (const row of rows) {
    const planned = row.cases.length * row.runs;
    const b = count(base, row);
    const f = count(final, row);
    const counts = `base ${b.passes}/${b.total}, final ${f.passes}/${f.total}`;
    if (b.total !== planned || f.total !== planned) {
      console.log(
        `${row.name}: incomplete, ${planned} runs a side planned, ${b.total} and ${f.total} valid`,
      );
      continue;
    }
    const [low, high] = dropBounds(b.passes, b.total, f.passes, f.total);
    console.log(
      `${row.name}: ${decide(low, high, row.margin)}, ${counts}, drop ${points(low)} to ${points(high)} points`,
    );
  }
}
