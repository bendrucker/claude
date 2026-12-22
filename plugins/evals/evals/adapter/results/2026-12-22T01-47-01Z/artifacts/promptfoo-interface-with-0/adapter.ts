import { constants, existsSync, statSync } from "node:fs";
import { cp, mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { $ } from "bun";
// Types only: this file sits outside `evals/`, so that package's dependencies do not resolve here.
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";
import type { Measured } from "./evals/trace";

/** The files under test, relative to the suite. `--ref` swaps these and nothing else. */
const ARTIFACTS = ["prompt.txt"];

/** The climb tooling's arm for each prompt label in the config. */
const ARMS: Record<string, string> = {
  "with-system-prompt": "with",
  "no-system-prompt": "without",
};

const CONFIG_FILES = ["promptfooconfig.yaml", "promptfooconfig.yml", "promptfooconfig.json"];

/** Where stored runs live, as `<suite>/runs/<run>/results.json`. */
const RUNS_DIR = "runs";
const RESULT_FILE = "results.json";

/** promptfoo's exit code when it finished and some assertion failed. */
const TESTS_FAILED = 100;

/** promptfoo's `ResultFailureReason.ERROR`: the provider or the harness failed, not an assertion. */
const FAILURE_ERROR = 2;

type Json = Record<string, unknown>;

interface Test extends Json {
  description?: string;
  vars?: Json;
  assert?: unknown[];
  metadata?: { tags?: string | string[] };
  options?: Json;
}

interface Config extends Json {
  defaultTest: Test;
  tests: Test[];
}

interface Component {
  pass: boolean;
  reason?: string;
  assertion?: { type?: string; metric?: string; weight?: number } | null;
}

/** The fields of one stored promptfoo result that this adapter reads. */
interface Row extends Json {
  testIdx: number;
  repeatIndex?: number;
  prompt: { label: string };
  provider?: { id?: string; label?: string };
  testCase: Test;
  vars?: Json;
  score: number;
  /** Also set to the first failed assertion's reason, so it does not mark an errored row. */
  error?: string | null;
  failureReason?: number;
  latencyMs?: number;
  cost?: number;
  tokenUsage?: { completion?: number };
  response?: { output?: unknown; error?: string; cached?: boolean; cost?: number } | null;
  gradingResult?: { componentResults?: Component[] | null } | null;
}

interface Stored extends Json {
  results: Json & { results: Row[]; prompts?: Json[] };
}

interface Cell {
  name: string;
  arm: string;
  rows: Row[];
}

interface Grade {
  name: string;
  passed: boolean;
  weight: number;
  explanation?: string | undefined;
}

/** A suite's config file, from the file itself or the directory holding it. */
function configPath(suite: string): string {
  const path = resolve(suite);
  if (existsSync(path) && statSync(path).isFile()) {
    return path;
  }
  const found = CONFIG_FILES.map((f) => join(path, f)).find((f) => existsSync(f));
  if (found === undefined) {
    throw new Error(`No ${CONFIG_FILES.join(", ")} in ${path}`);
  }
  return found;
}

async function parseFile(path: string): Promise<unknown> {
  if (![".yaml", ".yml", ".json"].includes(extname(path))) {
    throw new Error(`${path}: only YAML and JSON configs and test files are supported`);
  }
  // JSON is a subset of YAML.
  return Bun.YAML.parse(await Bun.file(path).text());
}

/** Makes every relative `file://` reference absolute, so the config can be read from elsewhere. */
function absolutize(value: unknown, dir: string): unknown {
  if (typeof value === "string") {
    return value.replace(/^file:\/\/(?!\/)/, () => `file://${dir}/`);
  }
  if (Array.isArray(value)) {
    return value.map((v) => absolutize(v, dir));
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, absolutize(v, dir)]));
  }
  return value;
}

/** The suite's config with test files inlined and `file://` references absolute. */
async function readConfig(suite: string): Promise<Config> {
  const path = configPath(suite);
  const config = absolutize(await parseFile(path), dirname(path)) as Json;
  const expand = async (entry: unknown): Promise<Test[]> => {
    if (Array.isArray(entry)) {
      return (await Promise.all(entry.map(expand))).flat();
    }
    if (typeof entry === "string") {
      const file = entry.replace(/^file:\/\//, "");
      return expand(absolutize(await parseFile(resolve(dirname(path), file)), dirname(path)));
    }
    return [entry as Test];
  };
  const tests = await expand(config.tests ?? []);
  const [defaultTest] = await expand(config.defaultTest ?? {});
  const names = tests.map((t) => caseName(t, path));
  const repeated = names.filter((n, i) => names.indexOf(n) !== i);
  if (repeated.length > 0) {
    throw new Error(`${path}: tests share a description: ${[...new Set(repeated)].join(", ")}`);
  }
  return { ...config, tests, defaultTest: defaultTest ?? {} };
}

/** A test's description is the only name that both the config and a stored result carry. */
function caseName(test: Test, path: string): string {
  if (!test.description) {
    throw new Error(`${path}: a test has no description, which names its case`);
  }
  return test.description;
}

/** A stored result file, from itself or the run directory holding it. */
function resultFile(path: string): string {
  const full = resolve(path);
  return existsSync(full) && statSync(full).isDirectory() ? join(full, RESULT_FILE) : full;
}

async function readStored(path: string): Promise<Stored> {
  const stored = (await Bun.file(path).json()) as Partial<Stored>;
  if (!Array.isArray(stored.results?.results) || stored.results.results.length === 0) {
    throw new Error(`${path} holds no promptfoo results`);
  }
  return stored as Stored;
}

/**
 * Groups rows by case and arm, in repeat order. `testIdx` counts each repeat as its own test, so
 * it orders rows but does not identify a case. Every method numbers a cell's runs by this order.
 */
function cellsOf(stored: Stored, path: string): Cell[] {
  const rows = stored.results.results;
  const providers = new Set(rows.map((r) => r.provider?.label || r.provider?.id));
  if (providers.size > 1) {
    throw new Error(
      `${path} mixes providers (${[...providers].join(", ")}), which would pool as one arm. Run one at a time with --filter-providers.`,
    );
  }
  const cells = new Map<string, Cell>();
  const ordered = rows.toSorted(
    (a, b) => (a.repeatIndex ?? 0) - (b.repeatIndex ?? 0) || a.testIdx - b.testIdx,
  );
  for (const row of ordered) {
    const name = caseName(row.testCase, path);
    const arm = ARMS[row.prompt.label];
    if (arm === undefined) {
      throw new Error(`${path}: prompt "${row.prompt.label}" has no arm in adapter.ts`);
    }
    const key = `${name}/${arm}`;
    const cell = cells.get(key) ?? { name, arm, rows: [] };
    cell.rows.push(row);
    cells.set(key, cell);
  }
  return [...cells.values()];
}

/** Why a row failed outside its assertions, or undefined for a row that was graded. */
function rowError(row: Row): string | undefined {
  if (row.failureReason !== FAILURE_ERROR && !row.response?.error) {
    return undefined;
  }
  return row.response?.error || row.error || "promptfoo recorded an error without a message";
}

function replyOf(row: Row): string | undefined {
  const output = row.response?.output;
  if (output == null || rowError(row) !== undefined) {
    return undefined;
  }
  return typeof output === "string" ? output : JSON.stringify(output);
}

/** A row's verdicts by metric, or by assertion type, numbered when a test repeats a name. */
function gradesOf(row: Row): Grade[] {
  const seen = new Map<string, number>();
  return (row.gradingResult?.componentResults ?? []).map((c) => {
    const base = c.assertion?.metric ?? c.assertion?.type ?? "assertion";
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    // `runError` in evals/result.ts looks for this prefix to leave a broken grader's run out.
    const threw = c.reason?.startsWith("Custom function threw error") === true;
    return {
      name: n === 1 ? base : `${base}-${n}`,
      passed: c.pass,
      weight: c.assertion?.weight ?? 1,
      explanation: threw ? `grader threw: ${c.reason}` : c.reason,
    };
  });
}

/** promptfoo writes 0 for a cost or token count the provider never reported, so 0 is unmeasured. */
const costOf = (row: Row) => row.response?.cost ?? (row.cost || undefined);

function measure(row: Row): Measured {
  if (rowError(row) !== undefined) {
    return {};
  }
  return {
    words: replyOf(row)?.split(/\s+/).filter(Boolean).length,
    // A cached reply's latency is the cache's.
    seconds:
      row.latencyMs === undefined || row.response?.cached === true
        ? undefined
        : row.latencyMs / 1000,
    tokens: row.tokenUsage?.completion || undefined,
    cost: costOf(row),
  };
}

/** Runs `promptfoo eval`, failing unless it finished and wrote `output`. */
async function promptfoo(cwd: string, config: string, output: string, args: string[]) {
  await mkdir(dirname(output), { recursive: true });
  const proc = Bun.spawn(["promptfoo", "eval", "--config", config, "--output", output, ...args], {
    cwd,
    env: { ...process.env, PROMPTFOO_FAILED_TEST_EXIT_CODE: String(TESTS_FAILED) },
    stdio: ["inherit", "inherit", "inherit"],
  });
  const code = await proc.exited;
  if (code !== 0 && code !== TESTS_FAILED) {
    throw new Error(`promptfoo eval exited ${code}, output path ${output}`);
  }
  if (!existsSync(output)) {
    throw new Error(`promptfoo eval exited ${code} without writing ${output}`);
  }
}

/**
 * Copies the working tree into `root` with the artifacts read at `ref`, and returns the suite's
 * directory there. The config, tests, and provider stay the working tree's, so every ref is graded
 * by the same cases, and the user's checkout is never touched.
 */
async function stageAt(dir: string, ref: string, root: string): Promise<string> {
  const repo = (await $`git rev-parse --show-toplevel`.cwd(dir).quiet().text()).trim();
  const prefix = (await $`git rev-parse --show-prefix`.cwd(dir).quiet().text()).trim();
  const runs = join(repo, prefix, RUNS_DIR);
  const modules: string[] = [];
  await cp(repo, root, {
    recursive: true,
    verbatimSymlinks: true,
    mode: constants.COPYFILE_FICLONE,
    filter: (source) => {
      const name = basename(source);
      if (name === "node_modules") {
        modules.push(relative(repo, source));
        return false;
      }
      if ((name === ".git" && source !== repo) || source === runs) {
        return false;
      }
      const stat = statSync(source, { throwIfNoEntry: false });
      return stat === undefined || stat.isFile() || stat.isDirectory();
    },
  });
  await Promise.all(modules.map((m) => symlink(join(repo, m), join(root, m))));
  const staged = join(root, prefix);
  for (const file of ARTIFACTS) {
    const shown = await $`git show ${`${ref}:./${file}`}`.cwd(dir).quiet().nothrow();
    if (shown.exitCode !== 0) {
      throw new Error(`Cannot read ${file} at ${ref}: ${shown.stderr.toString().trim()}`);
    }
    // Removed first, so a symlinked artifact is replaced instead of written through.
    await rm(join(staged, file), { force: true });
    await Bun.write(join(staged, file), shown.stdout);
  }
  return staged;
}

async function withTempDir<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "promptfoo-adapter-"));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Drops what would call a model or change the stored output again when a test is replayed. */
function gradingOnly(test: Test): Test {
  const { provider: _provider, providerOutput: _output, options, ...rest } = test;
  const { prefix: _p, suffix: _s, transform: _t, postprocess: _pp, ...kept } = options ?? {};
  return { ...rest, options: kept };
}

/**
 * Grades stored outputs under the current config by running promptfoo itself, with a provider that
 * returns each output verbatim. Assertions see the stored vars, but not the stored prompt.
 * Returns one graded row per input, in order.
 */
async function replay(suite: string, config: Config, items: [Row, Test][]): Promise<Row[]> {
  return withTempDir(async (dir) => {
    const outputs = JSON.stringify(items.map(([row]) => row.response?.output ?? ""));
    const provider = join(dir, "replay.mjs");
    await Bun.write(
      provider,
      `const outputs = ${outputs};
export default class Replay {
  id() { return "replay"; }
  async callApi(prompt) { return { output: outputs[Number(prompt)] }; }
}
`,
    );
    const {
      scenarios: _scenarios,
      extensions: _extensions,
      outputPath: _outputPath,
      commandLineOptions: _commandLineOptions,
      ...rest
    } = config;
    const tests = items.map(([row, test], i) => {
      // A `file://` var is stored as a path on the machine that ran it, so the config's wins.
      const vars = Object.entries(row.vars ?? {}).filter(
        ([, v]) => !(typeof v === "string" && v.startsWith("file://")),
      );
      return {
        ...gradingOnly(test),
        vars: { ...test.vars, ...Object.fromEntries(vars), replay_row: String(i) },
      };
    });
    const path = join(dir, "replay.json");
    await Bun.write(
      path,
      JSON.stringify({
        ...rest,
        prompts: [{ label: "replay", raw: "{{replay_row}}" }],
        providers: [`file://${provider}`],
        defaultTest: gradingOnly(config.defaultTest),
        tests,
        evaluateOptions: { repeat: 1 },
        sharing: false,
      }),
    );
    const output = join(dir, "graded.json");
    await promptfoo(dirname(configPath(suite)), path, output, ["--no-write", "--no-table"]);
    const graded = new Map(
      (await readStored(output)).results.results.map((r) => [Number(r.vars?.replay_row), r]),
    );
    return items.map(([row], i) => {
      const next = graded.get(i);
      const error = next === undefined ? "promptfoo returned no result" : rowError(next);
      if (next === undefined || error !== undefined) {
        throw new Error(`Re-scoring ${row.testCase.description} failed: ${error}`);
      }
      return next;
    });
  });
}

/** The stored row with its verdicts replaced by the replayed ones. */
function regraded(row: Row, next: Row): Row {
  const { error: _, ...rest } = row;
  return {
    ...rest,
    ...(next.error == null ? {} : { error: next.error }),
    success: next.success,
    score: next.score,
    failureReason: next.failureReason ?? 0,
    namedScores: next.namedScores,
    gradingResult: next.gradingResult ?? null,
    testCase: { ...row.testCase, assert: next.testCase.assert ?? [] },
  };
}

/** The verdicts that differ between two versions of a row, undefined for a grader now gone. */
function changed(before: Row, after: Row): [string, boolean | undefined][] {
  const was = new Map(gradesOf(before).map((g) => [g.name, g.passed]));
  const now = new Map(gradesOf(after).map((g) => [g.name, g.passed]));
  return [...new Set([...was.keys(), ...now.keys()])]
    .filter((name) => was.get(name) !== now.get(name))
    .map((name) => [name, now.get(name)]);
}

/** `promptfoo eval`: one `results.json` per run, holding outputs and verdicts together. */
const adapter: Adapter = {
  name: "promptfoo",

  async run(suite, { ref, label, remove, args }) {
    if (remove !== undefined && remove.length > 0) {
      throw new Error(
        `--remove is not supported: the only artifact is ${ARTIFACTS.join(", ")}, and the "without" arm already runs without it`,
      );
    }
    const config = configPath(suite);
    const dir = dirname(config);
    const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
    const suffix = (label ?? ref)?.replaceAll("/", "-");
    const run = suffix === undefined ? stamp : `${stamp}-${suffix}`;
    const output = join(dir, RUNS_DIR, run, RESULT_FILE);
    // A cached reply would repeat an earlier sample instead of drawing a new one.
    const flags = ["--no-cache", ...args];
    if (ref === undefined) {
      await promptfoo(dir, config, output, flags);
    } else {
      await withTempDir(async (root) => {
        const staged = await stageAt(dir, ref, root);
        await promptfoo(staged, join(staged, basename(config)), output, flags);
      });
    }
    const errors = cellsOf(await readStored(output), output).flatMap(({ name, arm, rows }) =>
      rows.flatMap((row, n) => {
        const error = rowError(row);
        return error === undefined ? [] : [`  ${name}/${arm}/${n}: ${error}`];
      }),
    );
    if (errors.length > 0) {
      console.error(
        [`${errors.length} runs errored and are left out of scores:`, ...errors].join("\n"),
      );
    }
    return output;
  },

  async read(path) {
    const file = resultFile(path);
    const cases = new Map<string, Loaded["result"]["cases"][number]>();
    const measured: Loaded["measured"] = new Map();
    for (const { name, arm, rows } of cellsOf(await readStored(file), file)) {
      const entry = cases.get(name) ?? { name, arms: {} };
      entry.arms[arm] = rows.map((row) => {
        const error = rowError(row);
        // promptfoo scores an errored row 0, which would read as the artifact failing.
        return error === undefined
          ? { score: row.score, graders: gradesOf(row), costUsd: costOf(row) }
          : { score: null, graders: [], error };
      });
      cases.set(name, entry);
      measured.set(`${name}/${arm}`, rows.map(measure));
    }
    return { result: { cases: [...cases.values()] }, measured };
  },

  async tags(suite) {
    const { tests, defaultTest } = await readConfig(suite);
    return new Map(
      tests.map((test) => {
        const tags = test.metadata?.tags ?? defaultTest.metadata?.tags ?? [];
        return [caseName(test, suite), [tags].flat()];
      }),
    );
  },

  async rescore(suite, path) {
    const file = resultFile(path);
    const stored = await readStored(file);
    const cells = cellsOf(stored, file);
    const config = await readConfig(suite);
    const tests = new Map(config.tests.map((t) => [caseName(t, suite), t]));
    // An errored row has no output to grade. A case that left the suite, or has no assertions,
    // keeps its recorded verdicts, since promptfoo passes an output nothing asserts on.
    const items = stored.results.results.flatMap((row): [Row, Test][] => {
      const test = tests.get(caseName(row.testCase, file));
      const asserts = [...(config.defaultTest.assert ?? []), ...(test?.assert ?? [])];
      return test === undefined || asserts.length === 0 || rowError(row) !== undefined
        ? []
        : [[row, test]];
    });
    const graded = items.length === 0 ? [] : await replay(suite, config, items);
    const next = new Map(items.map(([row], i) => [row, regraded(row, graded[i] ?? row)]));

    const dir = dirname(file);
    const out = join(dirname(dir), `${basename(dir)}-regraded`, basename(file));
    // The summaries describe the recorded verdicts, so a regraded result drops them.
    const { stats: _stats, repeatStability: _stability, prompts, ...rest } = stored.results;
    const results = {
      ...rest,
      prompts: prompts?.map(({ metrics: _, ...prompt }) => prompt),
      results: stored.results.results.map((row) => next.get(row) ?? row),
    };
    await Bun.write(out, JSON.stringify({ ...stored, results }, null, 2));

    const flips = cells.flatMap(({ name, arm, rows }) =>
      rows.flatMap((row, n) =>
        changed(row, next.get(row) ?? row).map(([grader, passed]): Flip => ({
          grader: `${name}/${grader}`,
          run: `${name}-${arm}-${n}`,
          passed,
        })),
      ),
    );
    return { path: out, flips };
  },

  // The provider answers in one completion with no tools, so a run has a reply and no calls.
  async traces(path) {
    const file = resultFile(path);
    return new Map(
      cellsOf(await readStored(file), file).map(({ name, arm, rows }) => [
        `${name}/${arm}`,
        rows.map((row): Transcript => ({ reply: replyOf(row), calls: [] })),
      ]),
    );
  },

  label: (path) => basename(dirname(resultFile(path))),
};

export default adapter;
