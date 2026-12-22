import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { $ } from "bun";
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";
import type { Measured } from "./evals/trace";

const CONFIG = "promptfooconfig.yaml";
/** The file under test, relative to the suite. */
const ARTIFACT = "prompt.txt";
/** Each arm by the label of the prompt that runs it. */
const ARMS: Record<string, string> = {
  "with-system-prompt": "with",
  "no-system-prompt": "without",
};
/** promptfoo's `failureReason` for a row whose provider call failed, as opposed to an assertion. */
const ERRORED = 2;

interface Assertion {
  type: string;
  metric?: string;
  weight?: number;
}
interface Response {
  output?: unknown;
  cost?: number;
  tokenUsage?: { completion?: number };
}
interface GradingResult {
  componentResults?: { pass: boolean; reason?: string; assertion?: Assertion | null }[] | null;
}
interface Row {
  testIdx: number;
  promptIdx: number;
  prompt: { label: string };
  vars: Record<string, unknown>;
  testCase: { description?: string; assert?: Assertion[] };
  response?: Response | null;
  gradingResult?: GradingResult | null;
  namedScores?: Record<string, number>;
  score: number;
  success: boolean;
  failureReason: number;
  /** Set to the first failed assertion's reason too, so `failureReason` is what tells an error. */
  error?: string | null;
  latencyMs?: number;
}
interface Stored {
  results: {
    prompts: Record<string, unknown>[];
    results: Row[];
    stats?: unknown;
    repeatStability?: unknown;
  };
}
interface Test {
  description?: string;
  vars?: Record<string, unknown>;
  metadata?: { tags?: string[] };
}
interface Config {
  tests: Test[];
  evaluateOptions?: Record<string, unknown>;
}
/** One stored row and its place among its case and arm's runs. */
interface Placed {
  name: string;
  arm: string;
  n: number;
  row: Row;
}

/** A result file, from itself or the directory holding its `results.json`. */
const resultFile = (path: string) =>
  resolve(path.endsWith(".json") ? path : join(path, "results.json"));

async function load(path: string): Promise<Stored> {
  const stored: Stored = await Bun.file(resultFile(path)).json();
  if (!Array.isArray(stored.results?.results)) {
    throw new Error(`${path} is not a promptfoo --output JSON file`);
  }
  return stored;
}

/** Every row by case, arm, and run, in promptfoo's test order whatever order the calls finished. */
function place(stored: Stored): Placed[] {
  const counts = new Map<string, number>();
  return stored.results.results
    .toSorted((a, b) => a.testIdx - b.testIdx || a.promptIdx - b.promptIdx)
    .map((row) => {
      const name = row.testCase.description;
      const arm = ARMS[row.prompt.label];
      if (name === undefined || arm === undefined) {
        throw new Error(
          `test ${row.testIdx} has description ${name} and prompt label ${row.prompt.label}, and the adapter needs a description and one of the labels ${Object.keys(ARMS).join(", ")}`,
        );
      }
      const n = counts.get(`${name}/${arm}`) ?? 0;
      counts.set(`${name}/${arm}`, n + 1);
      return { name, arm, n, row };
    });
}

/** Each placed row's value in run order, under its `<case>/<arm>`. */
function byCell<T>(placed: Placed[], value: (row: Row) => T): Map<string, T[]> {
  const cells = new Map<string, T[]>();
  for (const { name, arm, row } of placed) {
    const key = `${name}/${arm}`;
    cells.set(key, [...(cells.get(key) ?? []), value(row)]);
  }
  return cells;
}

const errorOf = (row: Row) =>
  row.failureReason === ERRORED ? (row.error ?? "provider error") : undefined;

function replyOf({ response }: Row): string | undefined {
  const output = response?.output;
  if (output === undefined || output === null) {
    return undefined;
  }
  return typeof output === "string" ? output : JSON.stringify(output);
}

/** One verdict per assertion, named by its metric. A name used twice in a case gets a number. */
function graders({ gradingResult }: Row) {
  const seen = new Map<string, number>();
  return (gradingResult?.componentResults ?? []).flatMap(({ pass, reason, assertion }) => {
    if (assertion == null) {
      return [];
    }
    const base = assertion.metric ?? assertion.type;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    const weight = assertion.weight ?? 1;
    return [
      {
        name: count === 1 ? base : `${base} ${count}`,
        passed: pass,
        weight,
        // promptfoo leaves a zero-weight assertion out of the score.
        scored: weight > 0,
        explanation: reason,
      },
    ];
  });
}

/** Tokens and cost come from the response, since promptfoo fills the row's own with zeros. */
function measure(row: Row): Measured {
  if (errorOf(row) !== undefined) {
    return {};
  }
  return {
    words: replyOf(row)?.split(/\s+/).filter(Boolean).length,
    seconds: row.latencyMs === undefined ? undefined : row.latencyMs / 1000,
    tokens: row.response?.tokenUsage?.completion,
    cost: row.response?.cost,
  };
}

async function readConfig(suite: string): Promise<Config> {
  const path = join(suite, CONFIG);
  const config = Bun.YAML.parse(await Bun.file(path).text()) as Config;
  if (!Array.isArray(config.tests) || config.tests.some((t) => t?.description === undefined)) {
    throw new Error(`${path} needs an inline \`tests\` list with a description on every test`);
  }
  return config;
}

/**
 * Calls `use` with a throwaway copy of the working-tree suite, so a run at a ref never touches
 * the checkout. `ref` replaces only the artifact.
 */
async function staged<T>(
  suite: string,
  ref: string | undefined,
  use: (dir: string) => Promise<T>,
): Promise<T> {
  const from = resolve(suite);
  const dir = await mkdtemp(join(tmpdir(), "promptfoo-climb-"));
  const skipped = new Set([".git", "node_modules", join(from, "results")]);
  try {
    await cp(from, dir, {
      recursive: true,
      filter: async (path) => {
        if (path !== from && (skipped.has(basename(path)) || skipped.has(path))) {
          return false;
        }
        const stat = await Bun.file(path).stat();
        return stat.isFile() || stat.isDirectory();
      },
    });
    if (existsSync(join(from, "node_modules"))) {
      await symlink(join(from, "node_modules"), join(dir, "node_modules"));
    }
    if (ref !== undefined) {
      const shown = await $`git cat-file blob ${`${ref}:./${ARTIFACT}`}`.cwd(from).quiet().nothrow();
      if (shown.exitCode !== 0) {
        throw new Error(`cannot read ${ARTIFACT} at ${ref}: ${shown.stderr.toString().trim()}`);
      }
      await Bun.write(join(dir, ARTIFACT), shown.stdout);
    }
    return await use(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Runs `promptfoo eval` in `cwd` and returns what it wrote to `output`. */
async function promptfoo(cwd: string, args: string[], output: string): Promise<Stored> {
  await mkdir(dirname(output), { recursive: true });
  // Without --no-cache a second run repeats the first one's replies and pools as if it were new.
  // --output takes several paths, so it goes last, where it can't swallow another argument.
  const proc = Bun.spawn(["promptfoo", "eval", ...args, "--no-cache", "--output", output], {
    cwd,
    env: { ...process.env, PROMPTFOO_FAILED_TEST_EXIT_CODE: "100" },
    stdio: ["inherit", "inherit", "inherit"],
  });
  const code = await proc.exited;
  // 100 means an assertion failed, which is a result.
  if (code !== 0 && code !== 100) {
    throw new Error(`promptfoo eval exited ${code}`);
  }
  if (!existsSync(output)) {
    throw new Error(`promptfoo eval exited ${code} without writing ${output}`);
  }
  return load(output);
}

const REPLAY_VAR = "climbReplay";
const REPLAY_PROVIDER = `import { readFileSync } from "node:fs";
const replies = JSON.parse(readFileSync(new URL("./climb-replies.json", import.meta.url), "utf8"));
export default class Replay {
  id() {
    return "climb-replay";
  }
  async callApi(_prompt, context) {
    const reply = replies[context.vars.${REPLAY_VAR} + "/" + context.prompt.label];
    return reply ?? { error: "no stored reply" };
  }
}
`;

/**
 * Grades the stored replies with promptfoo itself: the suite's current config, with its providers
 * swapped for one that returns each stored response. Returns the fresh rows by `replayKey`.
 */
async function replay(suite: string, config: Config, placed: Placed[]): Promise<Map<string, Row>> {
  const replies = Object.fromEntries(
    placed.map((p) => [replayKey(p), { ...p.row.response, latencyMs: p.row.latencyMs }]),
  );
  const tests = config.tests.flatMap((test) => {
    const runs = new Set(placed.filter((p) => p.name === test.description).map((p) => p.n));
    return [...runs].map((n) => ({
      ...test,
      vars: { ...test.vars, [REPLAY_VAR]: `${test.description}/${n}` },
    }));
  });
  const stored = await staged(suite, undefined, async (dir) => {
    const file = join(dir, "climb-replay.json");
    await Bun.write(join(dir, "climb-replay.mjs"), REPLAY_PROVIDER);
    await Bun.write(join(dir, "climb-replies.json"), JSON.stringify(replies));
    await Bun.write(
      file,
      JSON.stringify({
        ...config,
        providers: ["file://climb-replay.mjs"],
        evaluateOptions: { ...config.evaluateOptions, repeat: 1 },
        tests,
      }),
    );
    return promptfoo(dir, ["--config", file, "--no-write"], join(dir, "climb-replayed.json"));
  });
  return new Map(
    stored.results.results.map((row) => [`${row.vars[REPLAY_VAR]}/${row.prompt.label}`, row]),
  );
}

const replayKey = ({ name, n, row }: Placed) => `${name}/${n}/${row.prompt.label}`;

/** The verdicts that differ between two gradings of a run, undefined for a dropped grader. */
function flips({ name, arm, n, row }: Placed, next: Row): Flip[] {
  const was = new Map(graders(row).map((g) => [g.name, g.passed]));
  const now = new Map(graders(next).map((g) => [g.name, g.passed]));
  return [...new Set([...was.keys(), ...now.keys()])]
    .filter((grader) => was.get(grader) !== now.get(grader))
    .map((grader) => ({
      grader: `${name}/${grader}`,
      run: `${name}-${arm}-${n}`,
      passed: now.get(grader),
    }));
}

/** promptfoo, with `prompt.txt` as the artifact and the two labeled prompts as the arms. */
const adapter: Adapter = {
  name: "promptfoo",

  async run(suite, { ref, label, remove, args }) {
    if (remove !== undefined && remove.length > 0) {
      throw new Error(`promptfoo stages no plugins to remove from, only ${ARTIFACT}`);
    }
    const stamp = new Date()
      .toISOString()
      .replaceAll(":", "-")
      .replace(/\.\d+Z$/, "Z");
    const suffix = (label ?? ref)?.replaceAll("/", "-");
    const name = suffix === undefined ? stamp : `${stamp}-${suffix}`;
    const output = join(resolve(suite), "results", name, "results.json");
    const stored = await staged(suite, ref, (dir) => promptfoo(dir, args, output));
    const rows = stored.results.results;
    const errored = rows.filter((row) => errorOf(row) !== undefined);
    if (errored.length === rows.length) {
      throw new Error(
        `every run errored, results in ${output}: ${errored[0]?.error ?? "no test ran"}`,
      );
    }
    if (errored.length > 0) {
      console.error(
        `${errored.length} of ${rows.length} runs errored, and comparisons leave them out`,
      );
    }
    return output;
  },

  async read(path) {
    const placed = place(await load(path));
    const cases = new Map<string, Loaded["result"]["cases"][number]>();
    for (const { name, arm, row } of placed) {
      const found = cases.get(name) ?? { name, arms: {} };
      cases.set(name, found);
      const error = errorOf(row);
      (found.arms[arm] ??= []).push(
        error === undefined
          ? { score: row.score, graders: graders(row), costUsd: row.response?.cost }
          : { score: null, graders: [], error },
      );
    }
    return { result: { cases: [...cases.values()] }, measured: byCell(placed, measure) };
  },

  async tags(suite) {
    const { tests } = await readConfig(suite);
    return new Map(tests.map((t) => [t.description ?? "", t.metadata?.tags ?? []]));
  },

  async rescore(suite, path) {
    const config = await readConfig(suite);
    if (/"type":"(not-)?latency"/.test(JSON.stringify(config))) {
      throw new Error("a replayed reply has no latency of its own for a latency assertion to grade");
    }
    const source = resultFile(path);
    const stored = await load(source);
    // An errored run has no reply to grade, and a case gone from the suite has no graders. Both
    // keep what they recorded.
    const current = new Set(config.tests.map((t) => t.description));
    const placed = place(stored).filter(
      (p) => errorOf(p.row) === undefined && current.has(p.name),
    );
    const replayed = placed.length > 0 ? await replay(suite, config, placed) : new Map();
    const fresh = new Map<Row, Row>();
    const changed: Flip[] = [];
    for (const p of placed) {
      const row: Row | undefined = replayed.get(replayKey(p));
      if (row === undefined || errorOf(row) !== undefined) {
        throw new Error(`replay of ${replayKey(p)} failed: ${row?.error ?? "no result"}`);
      }
      if (!isDeepStrictEqual(row.response?.output, p.row.response?.output)) {
        throw new Error(`replay of ${replayKey(p)} graded a different reply than the stored one`);
      }
      changed.push(...flips(p, row));
      fresh.set(p.row, {
        ...p.row,
        gradingResult: row.gradingResult,
        namedScores: row.namedScores,
        score: row.score,
        success: row.success,
        failureReason: row.failureReason,
        error: row.error,
        testCase: { ...p.row.testCase, assert: row.testCase.assert },
      });
    }
    // The totals summarize the recorded verdicts, so a re-scored result drops them.
    const { stats: _stats, repeatStability: _stability, ...results } = stored.results;
    const out = join(`${dirname(source)}-regraded`, basename(source));
    await Bun.write(
      out,
      JSON.stringify(
        {
          ...stored,
          results: {
            ...results,
            prompts: results.prompts.map(({ metrics: _metrics, ...prompt }) => prompt),
            results: results.results.map((row) => fresh.get(row) ?? row),
          },
        },
        null,
        2,
      ),
    );
    return { path: out, flips: changed };
  },

  // The provider makes one text completion with no tools, so a run has no calls to list.
  async traces(path) {
    return byCell(place(await load(path)), (row): Transcript => ({
      reply: replyOf(row),
      calls: [],
    }));
  },

  label: (path) => basename(dirname(resultFile(path))),
};

export default adapter;
