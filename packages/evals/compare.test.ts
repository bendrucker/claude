import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadColumn } from "./column";
import { costRatios, render } from "./compare";
import { erroredRuns, readResult } from "./result";
import { loadTags } from "./suite";
import { traceMeasures, traceUsage } from "./trace";
import type { JsonObject } from "../decode/index";

interface RunSpec {
  score: number;
  graders: [name: string, passed: boolean, scored?: boolean, explanation?: string][];
  reply?: string | undefined;
  /** Fields of the trace's result line beside the reply. */
  stats?: JsonObject;
  error?: string | null | undefined;
  costUsd?: number | undefined;
  turns?: number | undefined;
}

/** Writes an aggregate-result.json with one case per entry, and a trace for each run with a reply. */
async function result(cases: Record<string, Record<string, RunSpec[]>>): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "compare-"));
  const writes: Promise<number>[] = [];
  const body = Object.entries(cases).map(([name, arms]) => ({
    name,
    arms: Object.fromEntries(
      Object.entries(arms).map(([arm, runs]) => [
        arm,
        runs.map((run, i) => {
          if (run.reply !== undefined) {
            const lines = [
              { type: "assistant" },
              { type: "result", result: run.reply, ...run.stats },
            ];
            writes.push(
              Bun.write(
                join(dir, "traces", `${name}-${arm}-${i}.jsonl`),
                lines.map((l) => JSON.stringify(l)).join("\n"),
              ),
            );
          }
          return {
            score: run.score,
            graders: run.graders.map(([g, passed, scored = true, explanation]) => ({
              name: g,
              passed,
              scored,
              explanation,
            })),
            error: run.error,
            costUsd: run.costUsd,
            turns: run.turns,
          };
        }),
      ]),
    ),
  }));
  writes.push(Bun.write(join(dir, "aggregate-result.json"), JSON.stringify({ cases: body })));
  await Promise.all(writes);
  return join(dir, "aggregate-result.json");
}

const pass = (score = 1): RunSpec => ({
  score,
  graders: [
    ["fact", true],
    ["fired", true, false],
  ],
  reply: "one two three",
  stats: { num_turns: 2, duration_ms: 10_000, total_cost_usd: 0.1, usage: { output_tokens: 500 } },
});
const fail = (): RunSpec => ({
  score: 0,
  graders: [
    ["fact", false],
    ["fired", false, false],
  ],
  reply: "one two three four five six",
  stats: { num_turns: 5, duration_ms: 30_000, total_cost_usd: 0.3, usage: { output_tokens: 900 } },
});

describe("loadColumn", () => {
  test("pools runs across result files and marks unscored graders as indicators", async () => {
    const a = await result({ c: { with: [pass()], without: [fail()] } });
    const b = await result({ c: { with: [fail()] } });
    const column = await loadColumn([a, b]);
    expect(column.get("c/with")).toEqual({
      scores: [1, 0],
      words: [3, 6],
      turns: [2, 5],
      seconds: [10, 30],
      tokens: [500, 900],
      cost: [0.1, 0.3],
      errored: 0,
      runCost: [],
      runTurns: [],
      missingCost: 2,
      graders: new Map([
        ["fact", [true, false]],
        ["fired (indicator)", [true, false]],
      ]),
    });
  });

  test("leaves errored runs out of the pool and counts them", async () => {
    const path = await result({
      c: {
        with: [
          pass(),
          { ...pass(), error: "exit 1: You've hit your session limit" },
          { ...fail(), graders: [["judge", false, true, "grader threw: judge call failed"]] },
        ],
      },
    });
    const cell = (await loadColumn([path])).get("c/with");
    expect([cell?.scores, cell?.errored]).toEqual([[1], 2]);
    expect(erroredRuns(await readResult(path))).toEqual([
      { label: "c/with/1: exit 1: You've hit your session limit", graded: true },
      { label: "c/with/2: grader threw: judge call failed", graded: true },
    ]);
  });

  test("reads a clean run's null error", async () => {
    const path = await result({ c: { with: [{ ...pass(), error: null }] } });
    expect((await loadColumn([path])).get("c/with")?.errored).toBe(0);
  });

  test("skips measures for runs without a trace", async () => {
    const path = await result({ c: { with: [{ ...pass(), reply: undefined }] } });
    const cell = (await loadColumn([path])).get("c/with");
    expect([cell?.words, cell?.turns, cell?.cost]).toEqual([[], [], []]);
  });
});

describe("traceMeasures", () => {
  const jsonl = (...lines: object[]) => lines.map((l) => JSON.stringify(l)).join("\n");

  test.each<{ name: string; trace: string; expected: ReturnType<typeof traceMeasures> }>([
    {
      name: "a full result line",
      trace: jsonl(
        { type: "assistant" },
        {
          type: "result",
          result: "two words",
          num_turns: 3,
          duration_ms: 1500,
          total_cost_usd: 0.02,
          usage: { output_tokens: 40 },
        },
      ),
      expected: { words: 2, turns: 3, seconds: 1.5, tokens: 40, cost: 0.02 },
    },
    {
      name: "a result line without stats",
      trace: jsonl({ type: "result", result: "one" }),
      expected: { words: 1 },
    },
    {
      name: "past a truncated earlier line",
      trace: `{"type":"assist\n${jsonl({ type: "result", result: "one", num_turns: 2 })}\n`,
      expected: { words: 1, turns: 2 },
    },
    {
      name: "null stats as absent",
      trace: jsonl({ type: "result", result: "one", total_cost_usd: null, usage: null }),
      expected: { words: 1 },
    },
    {
      name: "output tokens from modelUsage over usage",
      trace: jsonl({
        type: "result",
        usage: { output_tokens: 1 },
        modelUsage: { a: { outputTokens: 20 }, b: { outputTokens: 2 } },
      }),
      expected: { tokens: 22 },
    },
    { name: "no result line", trace: jsonl({ type: "assistant" }), expected: {} },
    { name: "an empty trace", trace: "", expected: {} },
  ])("reads $name", ({ trace, expected }) => {
    expect(traceMeasures(trace)).toEqual(expected);
  });
});

describe("traceUsage", () => {
  const jsonl = (...lines: object[]) => lines.map((l) => JSON.stringify(l)).join("\n");

  test.each<{ name: string; trace: string; expected: ReturnType<typeof traceUsage> }>([
    {
      name: "modelUsage summed across models, over usage",
      trace: jsonl({
        type: "result",
        usage: { input_tokens: 1, output_tokens: 1 },
        modelUsage: {
          "claude-opus-5-5": {
            inputTokens: 10,
            outputTokens: 20,
            cacheReadInputTokens: 5,
            cacheCreationInputTokens: 3,
          },
          "claude-haiku-5-5": { inputTokens: 1, outputTokens: 2 },
        },
      }),
      expected: { total: 41, output: 22 },
    },
    {
      name: "usage without modelUsage",
      trace: jsonl({
        type: "result",
        usage: {
          input_tokens: 100,
          output_tokens: 50,
          cache_creation_input_tokens: 10,
          cache_read_input_tokens: 5,
        },
      }),
      expected: { total: 165, output: 50 },
    },
    {
      name: "the last result line, since usage is cumulative",
      trace: jsonl(
        { type: "result", usage: { input_tokens: 1, output_tokens: 1 } },
        { type: "result", usage: { input_tokens: 9, output_tokens: 9 } },
      ),
      expected: { total: 18, output: 9 },
    },
    {
      name: "usage when modelUsage is empty",
      trace: jsonl({ type: "result", usage: { output_tokens: 4 }, modelUsage: {} }),
      expected: { total: 4, output: 4 },
    },
    {
      name: "nothing from a result line without either",
      trace: jsonl({ type: "result" }),
      expected: undefined,
    },
    { name: "nothing from an empty trace", trace: "", expected: undefined },
  ])("reads $name", ({ trace, expected }) => {
    expect(traceUsage(trace)).toEqual(expected);
  });
});

describe("render", () => {
  test("stars rows that moved and leads the markdown with them", async () => {
    const base = await result({ c: { with: Array.from({ length: 6 }, () => pass()) } });
    const next = await result({ c: { with: Array.from({ length: 6 }, fail) } });
    const columns = await Promise.all([loadColumn([base]), loadColumn([next])]);
    expect(
      render({ columns, labels: ["base", "next"], alpha: 0.1, markdown: true }),
    ).toMatchSnapshot();
  });

  test("reports a lone column with its scores open and nothing starred", async () => {
    const path = await result({ c: { with: [pass(), fail()], without: [fail()] } });
    const out = render({
      columns: [await loadColumn([path])],
      labels: ["run"],
      alpha: 0.1,
      markdown: true,
    });
    expect(out).toMatchSnapshot();
    expect(out).not.toContain("noise rule");
  });

  test("rolls case scores up by tag", async () => {
    const suite = mkdtempSync(join(tmpdir(), "suite-"));
    await Promise.all([
      Bun.write(join(suite, "a/case.yaml"), "tags: [dev]\n"),
      Bun.write(join(suite, "b/case.yaml"), "tags: [holdout]\n"),
    ]);
    const path = await result({
      a: { with: [pass(), pass(0.5)], without: [fail()] },
      b: { with: [fail()], without: [fail()] },
    });
    const column = await loadColumn([path]);
    const tags = await loadTags(suite);
    expect(render({ columns: [column], labels: ["base"], alpha: 0.1, tags })).toMatchSnapshot();
  });
});

test("leads the markdown with named rows whether or not they starred", async () => {
  const base = await result({
    c: { with: Array.from({ length: 6 }, () => pass()) },
    d: { with: Array.from({ length: 6 }, () => pass()) },
  });
  const next = await result({
    c: { with: Array.from({ length: 6 }, fail) },
    d: { with: Array.from({ length: 6 }, () => pass()) },
  });
  const columns = await Promise.all([loadColumn([base]), loadColumn([next])]);
  const options = { columns, labels: ["base", "next"], alpha: 0.1, markdown: true };
  const out = render({ ...options, rows: ["c/with/fact", "d/with"] });
  const lead = out.slice(out.indexOf("#### Targets"), out.indexOf("#### Starred"));
  expect(lead).toMatchInlineSnapshot(`
    "#### Targets and Guards

    | measure | row | base | next |
    | --- | --- | --- | --- |
    | Grader pass rate | c/with · fact | 1.00 | 0.00 (p=0.001)\\* |
    | Case score | d/with | 1.00 | 1.00 (p=1.000) |

    "
  `);
  expect(() => render({ ...options, rows: ["e/with"] })).toThrow("No score row named e/with");
});

test("marks cells too small to star", async () => {
  const base = await result({ c: { with: [fail(), fail()] } });
  const next = await result({ c: { with: [pass(), pass()] } });
  const columns = await Promise.all([loadColumn([base]), loadColumn([next])]);
  expect(render({ columns, labels: ["base", "next"], alpha: 0.1 })).toContain("1.00 (p=0.33)†");
});

test("marks a case whose errored runs left the pool", async () => {
  const base = await result({ c: { with: [fail()] } });
  const next = await result({ c: { with: [{ ...pass(), error: "exit 1: session limit" }] } });
  const columns = await Promise.all([loadColumn([base]), loadColumn([next])]);
  expect(render({ columns, labels: ["base", "next"], alpha: 0.1 })).toContain("c/with!");
});

describe("cost and turns", () => {
  const costed = (costUsd: number | undefined, turns = 3): RunSpec => ({
    score: 1,
    graders: [["fact", true]],
    costUsd,
    turns,
  });
  const load = async (...paths: Record<string, Record<string, RunSpec[]>>[]) =>
    Promise.all(paths.map(async (cases) => loadColumn([await result(cases)])));

  test.each<{ name: string; candidate: number[]; ratio: number }>([
    { name: "below the threshold", candidate: [0.15, 0.15, 0.15], ratio: 1.5 },
    { name: "at the threshold", candidate: [0.2, 0.2, 0.2], ratio: 2 },
    { name: "above the threshold", candidate: [0.3, 0.3, 0.3], ratio: 3 },
  ])("ratios candidate to base median $name", async ({ candidate, ratio }) => {
    const columns = await load(
      { c: { with: [0.1, 0.1, 0.1].map((x) => costed(x)) } },
      { c: { with: candidate.map((x) => costed(x)) } },
    );
    expect(costRatios(columns).ratios[0]).toBeCloseTo(ratio);
    expect(render({ columns, labels: ["base", "next"], alpha: 0.1 })).toContain(
      `x${ratio.toFixed(2)})`,
    );
  });

  test("skips a run missing costUsd and counts it", async () => {
    const columns = await load(
      { c: { with: [costed(0.1), costed(undefined)] } },
      { c: { with: [costed(0.2), costed(0.2)] } },
    );
    const { ratios, missing } = costRatios(columns);
    expect([ratios[0], missing]).toEqual([2, [1, 0]]);
    expect(render({ columns, labels: ["base", "next"], alpha: 0.1 })).toContain(
      "missing costUsd: base 1, next 0",
    );
  });

  test.each<{ name: string; runs: [number, number][]; cost: string; turns: string }>([
    {
      name: "an odd run count",
      runs: [
        [0.3, 9],
        [0.1, 1],
        [0.2, 5],
      ],
      cost: "0.200",
      turns: "5.0",
    },
    {
      name: "an even run count",
      runs: [
        [0.4, 8],
        [0.1, 2],
        [0.2, 4],
        [0.3, 6],
      ],
      cost: "0.250",
      turns: "5.0",
    },
  ])("reports per-case medians over $name", async ({ runs, cost, turns }) => {
    const [column = new Map()] = await load({
      c: { with: runs.map(([c, t]) => costed(c, t)) },
    });
    const out = render({ columns: [column], labels: ["run"], alpha: 0.1 });
    expect(out).toMatch(new RegExp(`c/with\\s*│\\s*${cost}`));
    expect(out).toMatch(new RegExp(`c/with\\s*│\\s*${turns}`));
  });
});
