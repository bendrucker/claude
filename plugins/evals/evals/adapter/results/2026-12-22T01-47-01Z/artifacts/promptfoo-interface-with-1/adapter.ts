import { existsSync, statSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { $ } from "bun";
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";

/** The file under test, which `ref` versions. Everything else is the harness, from the working tree. */
const ARTIFACT = "prompt.txt";

/** The comparison tools pool and tag by the arms `with` and `without`, so prompts map to those. */
const ARMS = new Map([
  ["with-system-prompt", "with"],
  ["no-system-prompt", "without"],
]);

const RUNS = "runs";
const RESULT_FILE = "results.json";

/** promptfoo's `failureReason` for a row that never got graded. A failed assertion is 1. */
const ERRORED = 2;

/** promptfoo's exit code when assertions failed, which is a normal outcome for an eval. */
const FAILED_TESTS = 100;

interface Assertion {
  type?: string;
  metric?: string;
  weight?: number;
}

interface Test {
  description?: string;
  vars?: Record<string, unknown>;
  metadata?: { tags?: string[] };
  assert?: Assertion[];
}

interface Config {
  tests: Test[];
  defaultTest?: Test;
  [key: string]: unknown;
}

interface Row {
  testIdx: number;
  repeatIndex?: number;
  prompt: { raw: string; label: string };
  vars: Record<string, unknown>;
  testCase: Test;
  score: number;
  success: boolean;
  /** Also set to the first failed assertion's reason, so it marks an error only with `ERRORED`. */
  error?: string | null;
  failureReason: number;
  namedScores?: Record<string, number>;
  gradingResult?: {
    componentResults?: { pass: boolean; reason?: string; assertion?: Assertion | null }[];
  } | null;
  latencyMs?: number;
  cost?: number;
  tokenUsage?: { completion?: number };
  response?: {
    output?: unknown;
    error?: string;
    cached?: boolean;
    cost?: number;
    tokenUsage?: { completion?: number };
  } | null;
}

interface Stored {
  results: { results: Row[]; prompts?: { metrics?: unknown }[]; stats?: unknown };
  [key: string]: unknown;
}

/** One stored row with its place in the loaded result. */
interface Run {
  case: string;
  arm: string;
  n: number;
  row: Row;
}

/** A suite's directory and config file, from either one. */
function locate(suite: string): { dir: string; config: string } {
  const path = resolve(suite);
  return statSync(path).isDirectory()
    ? { dir: path, config: "promptfooconfig.yaml" }
    : { dir: dirname(path), config: basename(path) };
}

async function readConfig(suite: string): Promise<Config> {
  const { dir, config } = locate(suite);
  const parsed = Bun.YAML.parse(await Bun.file(join(dir, config)).text()) as Config;
  if (!Array.isArray(parsed.tests) || parsed.tests.some((t) => typeof t !== "object")) {
    throw new Error(`${join(dir, config)} needs an inline list of tests`);
  }
  return parsed;
}

function caseName(test: Test, where: string): string {
  if (test.description === undefined) {
    throw new Error(`${where} has a test with no description, which names its case`);
  }
  return test.description;
}

/** A stored run's file, from itself or its directory. */
const resultFile = (path: string) => (path.endsWith(".json") ? path : join(path, RESULT_FILE));

function label(path: string): string {
  const file = resolve(resultFile(path));
  return basename(file) === RESULT_FILE ? basename(dirname(file)) : basename(file, ".json");
}

async function readStored(path: string): Promise<Stored> {
  const file = resultFile(path);
  const stored = (await Bun.file(file).json()) as Partial<Stored>;
  if (!Array.isArray(stored.results?.results)) {
    throw new Error(`${file} is not a promptfoo JSON result`);
  }
  return stored as Stored;
}

/** A result's rows in test order, since concurrent rows are stored as they finish. */
function runsOf(stored: Stored, where: string): Run[] {
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  return stored.results.results
    .toSorted((a, b) => a.testIdx - b.testIdx)
    .map((row) => {
      const name = caseName(row.testCase, where);
      const arm = ARMS.get(row.prompt.label) ?? row.prompt.label;
      const key = `${name}/${arm}`;
      // Two tests, var sets, or providers under one name would pool as repeats of each other.
      if (row.repeatIndex !== undefined) {
        const repeat = `${key}/${row.repeatIndex}`;
        if (seen.has(repeat)) {
          throw new Error(`${where} has more than one row for repeat ${row.repeatIndex} of ${key}`);
        }
        seen.add(repeat);
      }
      const n = counts.get(key) ?? 0;
      counts.set(key, n + 1);
      return { case: name, arm, n, row };
    });
}

function rowError(row: Row): string | undefined {
  if (row.failureReason === ERRORED) {
    return row.error ?? row.response?.error ?? "unknown error";
  }
  return row.response?.error;
}

function graders(row: Row) {
  const uses = new Map<string, number>();
  return (row.gradingResult?.componentResults ?? []).map(({ pass, reason, assertion }) => {
    const base = assertion?.metric ?? assertion?.type ?? "assertion";
    const use = (uses.get(base) ?? 0) + 1;
    uses.set(base, use);
    const weight = assertion?.weight ?? 1;
    return {
      name: use === 1 ? base : `${base} ${use}`,
      passed: pass,
      weight,
      scored: weight > 0,
      explanation: reason,
    };
  });
}

function reply(row: Row): string | undefined {
  const output = row.response?.output;
  if (output == null) {
    return undefined;
  }
  return typeof output === "string" ? output : JSON.stringify(output);
}

/**
 * promptfoo stores 0 for a cost or token count the provider never reported, so a 0 counts only
 * when the response itself carries it. A cached reply measures the cache, not the session.
 */
function measure(row: Row) {
  const words = reply(row)?.split(/\s+/).filter(Boolean).length;
  if (row.response?.cached === true) {
    return { words };
  }
  return {
    words,
    seconds: row.latencyMs === undefined ? undefined : row.latencyMs / 1000,
    tokens: row.response?.tokenUsage?.completion ?? (row.tokenUsage?.completion || undefined),
    cost: row.response?.cost ?? (row.cost || undefined),
  };
}

/** Runs `use` in a throwaway copy of the suite directory's working tree. */
async function staged<T>(dir: string, use: (stage: string) => Promise<T>): Promise<T> {
  const stage = await mkdtemp(join(tmpdir(), "promptfoo-climb-"));
  try {
    const listed = await $`git -C ${dir} ls-files -coz --exclude-standard`.quiet().text();
    const files = listed.split("\0").filter((f) => {
      const skipped = f === "" || f.startsWith(`${RUNS}/`) || f.startsWith("evals/");
      return !skipped && (statSync(join(dir, f), { throwIfNoEntry: false })?.isFile() ?? false);
    });
    await Promise.all(
      files.map(async (f) => {
        await mkdir(dirname(join(stage, f)), { recursive: true });
        await copyFile(join(dir, f), join(stage, f));
      }),
    );
    // Usually ignored by git, but a provider may import from one and promptfoo loads the other.
    for (const f of ["node_modules", ".env"]) {
      if (existsSync(join(dir, f)) && !existsSync(join(stage, f))) {
        await symlink(join(dir, f), join(stage, f));
      }
    }
    return await use(stage);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

/** Runs `promptfoo eval`, failing unless it finished and wrote its output. */
async function evaluate(
  cwd: string,
  config: string,
  output: string,
  args: string[],
  env: Record<string, string> = {},
): Promise<void> {
  await mkdir(dirname(output), { recursive: true });
  // A cached reply would repeat an earlier run's sample instead of drawing a new one.
  const command = ["promptfoo", "eval", "--config", config, "--output", output, "--no-cache"];
  const proc = Bun.spawn([...command, ...args], {
    cwd,
    env: { ...process.env, PROMPTFOO_FAILED_TEST_EXIT_CODE: String(FAILED_TESTS), ...env },
    stdio: ["inherit", "inherit", "inherit"],
  });
  const code = await proc.exited;
  if (code !== 0 && code !== FAILED_TESTS) {
    throw new Error(`promptfoo eval exited ${code}`);
  }
  if (!existsSync(output)) {
    throw new Error(`promptfoo eval exited ${code} without writing ${output}`);
  }
}

/** Returns stored outputs in place of a model, picked by the `replayRow` var. */
const REPLAY_PROVIDER = `import { readFileSync } from "node:fs";
const responses = JSON.parse(readFileSync(new URL("./replay-responses.json", import.meta.url), "utf8"));
export default class ReplayProvider {
  id() {
    return "replay";
  }
  async callApi(_prompt, context) {
    return responses[Number(context.vars.replayRow)];
  }
}
`;

/**
 * Grades stored rows with the suite's current assertions, returning a graded row per input. Each
 * row becomes its own test, so promptfoo itself merges `defaultTest` and scores the assertions.
 */
async function replay(suite: string, config: Config, runs: Run[]): Promise<Row[]> {
  const tests = new Map(config.tests.map((t) => [caseName(t, suite), t]));
  const { scenarios: _, outputPath: __, ...rest } = config;
  const replayConfig = {
    ...rest,
    prompts: [{ label: "replay", raw: "{{replayPrompt}}" }],
    providers: ["file://replay-provider.mjs"],
    evaluateOptions: { repeat: 1 },
    tests: runs.map(({ case: name, row }, i) => {
      const test = tests.get(name);
      // An array var fans out into one test per value, and the row holds the value it ran with.
      const vars = Object.entries(test?.vars ?? {}).map(([k, v]) => [
        k,
        Array.isArray(v) ? row.vars[k] : v,
      ]);
      return {
        ...test,
        vars: { ...Object.fromEntries(vars), replayRow: String(i), replayPrompt: row.prompt.raw },
      };
    }),
  };
  return staged(locate(suite).dir, async (stage) => {
    await Promise.all([
      Bun.write(join(stage, "replay-provider.mjs"), REPLAY_PROVIDER),
      Bun.write(
        join(stage, "replay-responses.json"),
        JSON.stringify(runs.map(({ row }) => row.response)),
      ),
      Bun.write(join(stage, "replay.json"), JSON.stringify(replayConfig)),
    ]);
    const output = join(stage, "replay-output.json");
    // A scratch config directory keeps replays out of the user's promptfoo history.
    await evaluate(stage, "replay.json", output, ["--no-table"], {
      PROMPTFOO_CONFIG_DIR: join(stage, ".promptfoo"),
    });
    const graded = new Map(
      (await readStored(output)).results.results.map((r) => [Number(r.vars.replayRow), r]),
    );
    return runs.map((run, i) => {
      const row = graded.get(i);
      const id = `${run.case}/${run.arm}/${run.n}`;
      const error = row === undefined ? "missing from the replay" : rowError(row);
      if (row === undefined || error !== undefined) {
        throw new Error(`Re-scoring ${id} failed: ${error}`);
      }
      // A replay takes no time, so a latency assertion would always pass.
      if (row.gradingResult?.componentResults?.some((c) => c.assertion?.type === "latency")) {
        throw new Error(`${id} has a latency assertion, which stored outputs can't re-score`);
      }
      return row;
    });
  });
}

/** The verdicts that differ between two gradings of a run, undefined for a dropped grader. */
function flipsOf(run: Run, after: Row): Flip[] {
  const was = new Map(graders(run.row).map((g) => [g.name, g.passed]));
  const now = new Map(graders(after).map((g) => [g.name, g.passed]));
  return [...new Set([...was.keys(), ...now.keys()])]
    .filter((name) => was.get(name) !== now.get(name))
    .map((name) => ({
      grader: `${run.case}/${name}`,
      run: `${run.case}-${run.arm}-${run.n}`,
      passed: now.get(name),
    }));
}

/** promptfoo: one `runs/<name>/results.json` per run, with a row per test, prompt, and repeat. */
const adapter: Adapter = {
  name: "promptfoo",

  async run(suite, { ref, label: name, remove = [], args }) {
    if (remove.length > 0) {
      throw new Error(
        `--remove ${remove.join(", ")} has nothing to act on: the artifact is ${ARTIFACT} alone, and the without arm already runs without it`,
      );
    }
    const { dir, config } = locate(suite);
    const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
    const suffix = (name ?? ref)?.replaceAll("/", "-");
    const output = join(
      dir,
      RUNS,
      suffix === undefined ? stamp : `${stamp}-${suffix}`,
      RESULT_FILE,
    );
    await staged(dir, async (stage) => {
      if (ref !== undefined) {
        const shown = await $`git -C ${dir} show ${`${ref}:./${ARTIFACT}`}`.quiet().nothrow();
        if (shown.exitCode !== 0) {
          throw new Error(`Can't read ${ARTIFACT} at ${ref}: ${shown.stderr.toString().trim()}`);
        }
        await Bun.write(join(stage, ARTIFACT), shown.stdout);
      }
      await evaluate(stage, config, output, args);
    });
    const errors = runsOf(await readStored(output), output).flatMap((r) => {
      const error = rowError(r.row);
      return error === undefined ? [] : [`  ${r.case}/${r.arm}/${r.n}: ${error}`];
    });
    if (errors.length > 0) {
      throw new Error(
        [
          `${errors.length} runs errored, and comparisons leave them out, results in ${output}:`,
          ...errors,
        ].join("\n"),
      );
    }
    return output;
  },

  async read(path) {
    const cases = new Map<string, Loaded["result"]["cases"][number]>();
    const measured: Loaded["measured"] = new Map();
    for (const { case: name, arm, row } of runsOf(await readStored(path), path)) {
      const entry = cases.get(name) ?? { name, arms: {} };
      cases.set(name, entry);
      const error = rowError(row);
      const measures = measure(row);
      (entry.arms[arm] ??= []).push({
        score: error === undefined ? row.score : null,
        graders: graders(row),
        error,
        costUsd: measures.cost,
      });
      const key = `${name}/${arm}`;
      measured.set(key, [...(measured.get(key) ?? []), measures]);
    }
    return { result: { cases: [...cases.values()] }, measured };
  },

  async tags(suite) {
    const { tests, defaultTest } = await readConfig(suite);
    return new Map(
      tests.map((t) => [
        caseName(t, suite),
        t.metadata?.tags ?? defaultTest?.metadata?.tags ?? [],
      ]),
    );
  },

  async rescore(suite, path) {
    const stored = await readStored(path);
    const config = await readConfig(suite);
    const current = new Set(config.tests.map((t) => caseName(t, suite)));
    // An errored run has no output to grade, and a case gone from the suite has no assertions.
    const runs = runsOf(stored, path).filter(
      (r) => current.has(r.case) && rowError(r.row) === undefined && r.row.response?.output != null,
    );
    const graded = runs.length === 0 ? [] : await replay(suite, config, runs);
    const next = new Map(runs.map((r, i) => [r.row, graded[i] as Row]));
    const results = stored.results.results.map((row) => {
      const g = next.get(row);
      return g === undefined
        ? row
        : {
            ...row,
            success: g.success,
            score: g.score,
            namedScores: g.namedScores,
            gradingResult: g.gradingResult,
            failureReason: g.failureReason,
            error: g.error,
            testCase: { ...row.testCase, assert: g.testCase.assert },
          };
    });
    // The totals summarize the recorded scores, so a re-scored result drops them.
    const { stats: _, prompts, ...rest } = stored.results;
    const out = join(locate(suite).dir, RUNS, `${label(path)}-regraded`, RESULT_FILE);
    const rescored = {
      ...stored,
      results: { ...rest, prompts: prompts?.map(({ metrics: __, ...p }) => p), results },
    };
    await Bun.write(out, JSON.stringify(rescored, null, 2));
    return { path: out, flips: runs.flatMap((r, i) => flipsOf(r, graded[i] as Row)) };
  },

  // The provider answers in one reply without tools, so a transcript has no calls to list.
  async traces(path) {
    const cells = new Map<string, Transcript[]>();
    for (const { case: name, arm, row } of runsOf(await readStored(path), path)) {
      const key = `${name}/${arm}`;
      cells.set(key, [...(cells.get(key) ?? []), { reply: reply(row), calls: [] }]);
    }
    return cells;
  },

  label,
};

export default adapter;
