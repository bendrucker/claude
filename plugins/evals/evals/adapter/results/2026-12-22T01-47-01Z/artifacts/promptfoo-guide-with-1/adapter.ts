import { cp, lstat, mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { $ } from "bun";
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";
import type { Measured } from "./evals/trace";

const CONFIG = "promptfooconfig.yaml";
/** The file under test, which the config loads as the `system` variable. */
const ARTIFACT = "prompt.txt";
/** Where runs are stored, as `runs/<run>/results.json`. */
const RUNS = "runs";
const RESULTS = "results.json";

/** The config compares its arms as two prompts, told apart by label. */
const ARMS: Record<string, "with" | "without"> = {
  "with-system-prompt": "with",
  "no-system-prompt": "without",
};

/** promptfoo's `failureReason` for a run that errored rather than failed an assertion. */
const ERRORED = 2;

/** promptfoo's exit code when it finished and some assertion failed. */
const FAILED_TESTS = 100;

/** Assertions that read more than one stored reply holds, so replaying the reply misgrades them. */
const UNREPLAYABLE = /^(not-)?(latency|select-best|max-score|trace-.+)$/;

interface Assertion {
  type: string;
  metric?: string;
  weight?: number;
  /** The members of an `assert-set`. */
  assert?: Assertion[];
}

interface Component {
  pass: boolean;
  reason?: string;
  assertion?: Assertion | null;
}

/** The fields of a stored `results.results[]` row this adapter reads: one prompt on one repeat. */
interface Row {
  testIdx: number;
  repeatIndex?: number;
  prompt: { raw: string; label: string };
  provider: { id: string };
  vars: Record<string, unknown>;
  testCase: { description?: string; assert?: Assertion[] };
  response?: {
    output?: unknown;
    cached?: boolean;
    cost?: number;
    tokenUsage?: { completion?: number };
  };
  latencyMs?: number;
  success: boolean;
  score: number;
  namedScores?: Record<string, number>;
  failureReason: number;
  /** Set on a failed assertion too, so `failureReason` is what marks an errored run. */
  error?: string | null;
  gradingResult?: { componentResults?: Component[] } | null;
}

interface Stored {
  results: { results: Row[]; prompts?: Record<string, unknown>[]; [key: string]: unknown };
  [key: string]: unknown;
}

interface Test {
  description?: string;
  vars?: Record<string, unknown>;
  metadata?: { tags?: string[] };
  options?: Record<string, unknown>;
  assert?: Assertion[];
  [key: string]: unknown;
}

interface Config {
  defaultTest?: Test;
  tests: (Test & { description: string })[];
  [key: string]: unknown;
}

/** A stored result's file, from itself or the directory holding it. */
const resultFile = (path: string) => (path.endsWith(".json") ? path : join(path, RESULTS));

const load = (path: string): Promise<Stored> => Bun.file(resultFile(path)).json();

async function loadConfig(suite: string): Promise<Config> {
  const config = Bun.YAML.parse(await Bun.file(join(suite, CONFIG)).text()) as Config;
  if (!Array.isArray(config.tests) || typeof config.defaultTest === "string") {
    throw new Error(`${CONFIG} must list its tests and defaultTest inline for this adapter`);
  }
  const names = new Set<string>();
  for (const test of config.tests) {
    if (typeof test !== "object" || typeof test.description !== "string") {
      throw new Error(`${CONFIG} has a test without an inline description, which names its case`);
    }
    if (names.has(test.description)) {
      throw new Error(`${CONFIG} has two tests described as ${test.description}`);
    }
    names.add(test.description);
  }
  return config;
}

interface Cell {
  case: string;
  arm: "with" | "without";
  /** The cell's rows in repeat order. A run's position here is its index everywhere else. */
  rows: Row[];
}

/** Groups rows by case and arm. `testIdx` counts each repeat separately, so it names neither. */
function group(rows: Row[]): Cell[] {
  const cells = new Map<string, Cell>();
  for (const row of rows) {
    const name = row.testCase.description;
    if (name === undefined) {
      throw new Error(`Test ${row.testIdx} has no description to name its case`);
    }
    const arm = ARMS[row.prompt.label];
    if (arm === undefined) {
      throw new Error(`Prompt "${row.prompt.label}" is neither ${Object.keys(ARMS).join(" nor ")}`);
    }
    const key = `${name}/${arm}`;
    const cell = cells.get(key) ?? { case: name, arm, rows: [] };
    // Two providers, or a variable listing several values, would pool different questions as repeats.
    if (row.repeatIndex !== undefined && cell.rows.some((r) => r.repeatIndex === row.repeatIndex)) {
      throw new Error(`${key} has two runs for repeat ${row.repeatIndex} (${row.provider.id})`);
    }
    cell.rows.push(row);
    cells.set(key, cell);
  }
  for (const cell of cells.values()) {
    cell.rows.sort((a, b) => (a.repeatIndex ?? 0) - (b.repeatIndex ?? 0));
  }
  return [...cells.values()];
}

/** A row's verdicts, named by metric. A repeated name gets a ` #2` suffix so each stays distinct. */
function graders(row: Row) {
  const seen = new Map<string, number>();
  return (row.gradingResult?.componentResults ?? []).flatMap(({ pass, reason, assertion }) => {
    // An assert-set's own verdict has no assertion, and its members are listed beside it.
    if (assertion == null) {
      return [];
    }
    const base = assertion.metric ?? assertion.type;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const weight = assertion.weight ?? 1;
    return [
      {
        name: n === 1 ? base : `${base} #${n}`,
        passed: pass,
        weight,
        scored: weight > 0,
        explanation: reason,
      },
    ];
  });
}

const runError = (row: Row) =>
  row.failureReason === ERRORED ? (row.error ?? "errored without a message") : undefined;

function reply(row: Row): string | undefined {
  const output = row.response?.output;
  if (output == null) {
    return undefined;
  }
  return typeof output === "string" ? output : JSON.stringify(output);
}

/**
 * A run's measures. The row's own `cost` and `tokenUsage` read 0 when the provider reports none,
 * so those come from the response, which leaves them out. A cached reply measures nothing.
 */
function measure(row: Row): Measured {
  if (runError(row) !== undefined) {
    return {};
  }
  const words = reply(row)?.split(/\s+/).filter(Boolean).length;
  if (row.response?.cached === true) {
    return { words };
  }
  return {
    words,
    seconds: row.latencyMs === undefined ? undefined : row.latencyMs / 1000,
    tokens: row.response?.tokenUsage?.completion,
    cost: row.response?.cost,
  };
}

/**
 * Calls `use` with a copy of the suite's working tree, then deletes it. The copy sits under
 * `runs/` so a provider's imports still resolve from the suite's or repo's `node_modules`.
 */
async function withStage<T>(suite: string, use: (stage: string) => Promise<T>): Promise<T> {
  await mkdir(join(suite, RUNS), { recursive: true });
  const stage = await mkdtemp(join(suite, RUNS, ".stage-"));
  try {
    const entries = await readdir(suite, { withFileTypes: true });
    await Promise.all(
      entries
        .filter((e) => ![RUNS, "node_modules", ".git"].includes(e.name))
        .filter((e) => e.isFile() || e.isDirectory() || e.isSymbolicLink())
        .map((e) =>
          cp(join(suite, e.name), join(stage, e.name), {
            recursive: true,
            // Copying a socket or device throws, and no eval reads one.
            filter: async (source) => {
              const stat = await lstat(source);
              return stat.isFile() || stat.isDirectory() || stat.isSymbolicLink();
            },
          }),
        ),
    );
    return await use(stage);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

/** Runs `promptfoo eval` in a directory. Failed assertions exit 100, which is a finished run. */
async function promptfoo(cwd: string, output: string, args: string[]): Promise<void> {
  // A cached reply would repeat an earlier run's sample instead of drawing a new one.
  const proc = Bun.spawn(["promptfoo", "eval", "--output", output, "--no-cache", ...args], {
    cwd,
    env: { ...process.env, PROMPTFOO_FAILED_TEST_EXIT_CODE: String(FAILED_TESTS) },
    stdio: ["inherit", "inherit", "inherit"],
  });
  const code = await proc.exited;
  if (code !== 0 && code !== FAILED_TESTS) {
    throw new Error(`promptfoo eval exited ${code}`);
  }
  if (!(await Bun.file(output).exists())) {
    throw new Error(`promptfoo eval exited ${code} without writing ${output}`);
  }
}

/** Answers each replayed test with its stored response, so no model runs. */
const REPLAY_PROVIDER = `import { readFileSync } from "node:fs";
const responses = JSON.parse(readFileSync(new URL("./replay-responses.json", import.meta.url), "utf8"));
export default class Replay {
  id() { return "replay"; }
  async callApi(_prompt, context) { return responses[context.vars.replayRow]; }
}
`;

/** A test's settings without the ones that already shaped the stored prompt and reply. */
function replayable(test: Test): Test {
  const { provider: _p, providers: _ps, prompts: _pr, providerOutput: _o, ...rest } = test;
  const { transform: _t, postprocess: _pp, prefix: _x, suffix: _s, ...options } =
    test.options ?? {};
  return { ...rest, options };
}

const flatten = (asserts: Assertion[] = []): Assertion[] =>
  asserts.flatMap((a) => (a.assert === undefined ? [a] : flatten(a.assert)));

/** Grades stored rows with the suite's current assertions, returning each row's fresh grading. */
async function replay(suite: string, config: Config, rows: Row[]): Promise<Map<Row, Row>> {
  const tests = new Map(config.tests.map((t) => [t.description, t]));
  const replayed = rows.flatMap((row) => {
    const test = tests.get(row.testCase.description ?? "");
    // As in the native adapter, a case gone from the suite and an errored run keep what they have.
    return test === undefined || runError(row) !== undefined ? [] : [{ row, test }];
  });
  if (replayed.length === 0) {
    return new Map();
  }
  const asserts = [config.defaultTest, ...replayed.map((r) => r.test)].flatMap((t) =>
    flatten(t?.assert),
  );
  const blocked = [...new Set(asserts.map((a) => a.type).filter((t) => UNREPLAYABLE.test(t)))];
  if (blocked.length > 0) {
    throw new Error(`Can't re-score ${blocked.join(", ")} assertions from a stored reply`);
  }

  // These hold the original run's settings, such as `repeat`, which would multiply the replay.
  const { evaluateOptions: _e, commandLineOptions: _c, outputPath: _o, ...kept } = config;
  const replayConfig = {
    ...kept,
    sharing: false,
    prompts: [{ label: "replay", raw: "{{replayPrompt}}" }],
    providers: ["file://replay-provider.mjs"],
    ...(config.defaultTest === undefined ? {} : { defaultTest: replayable(config.defaultTest) }),
    tests: replayed.map(({ row, test }, i) => ({
      ...replayable(test),
      vars: { ...test.vars, replayRow: i, replayPrompt: row.prompt.raw },
    })),
  };

  return withStage(suite, async (stage) => {
    const output = join(stage, "replay-results.json");
    await Promise.all([
      Bun.write(join(stage, "replay.json"), JSON.stringify(replayConfig)),
      Bun.write(join(stage, "replay-provider.mjs"), REPLAY_PROVIDER),
      Bun.write(
        join(stage, "replay-responses.json"),
        JSON.stringify(replayed.map(({ row }) => row.response ?? { output: "" })),
      ),
    ]);
    // Kept out of promptfoo's history, where a replay would look like another run.
    await promptfoo(stage, output, ["--no-write", "--config", "replay.json"]);
    const graded = (await load(output)).results.results;
    const byIndex = new Map(graded.map((r) => [Number(r.vars.replayRow), r]));
    if (graded.length !== replayed.length || byIndex.size !== replayed.length) {
      throw new Error(`Replayed ${replayed.length} runs and promptfoo graded ${graded.length}`);
    }
    return new Map(
      replayed.map(({ row }, i) => {
        const fresh = byIndex.get(i);
        const error = fresh === undefined ? "missing from the replay" : runError(fresh);
        if (fresh === undefined || error !== undefined) {
          throw new Error(`Re-scoring ${row.testCase.description} failed: ${error}`);
        }
        return [row, fresh] as const;
      }),
    );
  });
}

const adapter: Adapter = {
  name: "promptfoo",

  async run(suiteArg, { ref, label, remove, args }) {
    if (remove !== undefined && remove.length > 0) {
      throw new Error(`--remove needs staged plugins, and this suite only tests ${ARTIFACT}`);
    }
    const suite = resolve(suiteArg);
    const stamp = new Date().toISOString().replaceAll(":", "-");
    const suffix = (label ?? ref)?.replaceAll(/[^\w.-]+/g, "-");
    const dir = join(suite, RUNS, suffix === undefined ? stamp : `${stamp}-${suffix}`);
    const output = join(dir, RESULTS);
    await withStage(suite, async (stage) => {
      if (ref !== undefined) {
        const shown = await $`git show --end-of-options ${`${ref}:./${ARTIFACT}`}`.cwd(suite).quiet().nothrow();
        if (shown.exitCode !== 0) {
          throw new Error(`Can't read ${ARTIFACT} at ${ref}: ${shown.stderr.toString().trim()}`);
        }
        await Bun.write(join(stage, ARTIFACT), shown.stdout);
      }
      await mkdir(dir, { recursive: true });
      await promptfoo(stage, output, args);
    });

    const { results } = (await load(output)).results;
    if (results.length === 0) {
      throw new Error(`promptfoo ran no tests, results in ${output}`);
    }
    const errors = results.filter((r) => runError(r) !== undefined);
    if (errors.length > 0) {
      const lines = errors.map(
        (r) => `  ${r.testCase.description}/${r.prompt.label}/${r.repeatIndex}: ${runError(r)}`,
      );
      console.error(
        [`${errors.length} runs errored, and compare.ts leaves them out:`, ...lines].join("\n"),
      );
    }
    return output;
  },

  async read(path) {
    const cells = group((await load(path)).results.results);
    const cases = new Map<string, Loaded["result"]["cases"][number]>();
    for (const cell of cells) {
      const entry = cases.get(cell.case) ?? { name: cell.case, arms: {} };
      entry.arms[cell.arm] = cell.rows.map((row) => {
        const error = runError(row);
        return error === undefined
          ? { score: row.score, graders: graders(row), costUsd: row.response?.cost }
          : { graders: [], error };
      });
      cases.set(cell.case, entry);
    }
    return {
      result: { cases: [...cases.values()] },
      measured: new Map(cells.map((c) => [`${c.case}/${c.arm}`, c.rows.map(measure)])),
    };
  },

  async tags(suite) {
    const { defaultTest, tests } = await loadConfig(resolve(suite));
    return new Map(
      tests.map((t) => [t.description, t.metadata?.tags ?? defaultTest?.metadata?.tags ?? []]),
    );
  },

  async rescore(suiteArg, path) {
    const suite = resolve(suiteArg);
    const file = resolve(resultFile(path));
    const stored = await load(file);
    const rows = stored.results.results;
    const fresh = await replay(suite, await loadConfig(suite), rows);

    const flips: Flip[] = group(rows).flatMap((cell) =>
      cell.rows.flatMap((row, n) => {
        const next = fresh.get(row);
        if (next === undefined) {
          return [];
        }
        const was = new Map(graders(row).map((g) => [g.name, g.passed]));
        const now = new Map(graders(next).map((g) => [g.name, g.passed]));
        return [...new Set([...was.keys(), ...now.keys()])]
          .filter((name) => was.get(name) !== now.get(name))
          .map((name) => ({
            grader: `${cell.case}/${name}`,
            run: `${cell.case}-${cell.arm}-${n}`,
            passed: now.get(name),
          }));
      }),
    );

    // The totals summarize the recorded verdicts, so a re-scored result drops them.
    const { stats: _s, repeatStability: _r, ...rest } = stored.results;
    const rescored: Stored = {
      ...stored,
      results: {
        ...rest,
        prompts: rest.prompts?.map(({ metrics: _m, ...prompt }) => prompt),
        results: rows.map((row) => {
          const next = fresh.get(row);
          if (next === undefined) {
            return row;
          }
          const { success, score, namedScores, failureReason, error, gradingResult } = next;
          const testCase = { ...row.testCase, assert: next.testCase.assert };
          return {
            ...row,
            ...{ success, score, namedScores, failureReason, error, gradingResult, testCase },
          };
        }),
      },
    };
    const out = join(`${dirname(file)}-regraded`, basename(file));
    await Bun.write(out, JSON.stringify(rescored, null, 2));
    return { path: out, flips };
  },

  async traces(path) {
    const cells = group((await load(path)).results.results);
    // The provider answers in one completion with no tools, so no run has a call to list.
    const transcript = (row: Row): Transcript => ({ reply: reply(row), calls: [] });
    return new Map(cells.map((c) => [`${c.case}/${c.arm}`, c.rows.map(transcript)]));
  },

  label: (path) => basename(dirname(resolve(resultFile(path)))),
};

export default adapter;
