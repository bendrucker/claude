import { cp, lstat, mkdtemp, realpath, rm, stat, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { $ } from "bun";
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";
import type { Measured } from "./evals/trace";

// Everything from `./evals` is a type, so this file loads without that package's dependencies.

/** What the evals test, relative to the suite. `run` reads these at `ref`, and all else as it stands. */
const ARTIFACTS = ["prompt.txt"];

/** The climb tooling compares a `with` and a `without` arm, which here are the two prompts. */
const ARMS = new Map([
  ["with-system-prompt", "with"],
  ["no-system-prompt", "without"],
]);

const CONFIGS = ["promptfooconfig.yaml", "promptfooconfig.yml", "promptfooconfig.json"];

const RESULT_FILE = "results.json";

/** promptfoo's `ResultFailureReason.ERROR`. A failed assertion is 1, and also sets `error`. */
const ERRORED = 2;

/** promptfoo's exit code for a completed eval in which some test failed. */
const TESTS_FAILED = 100;

/** Assertions on how a session ran, which replaying its reply cannot reproduce. */
const UNREPLAYABLE = /^(not-)?(latency$|trace-|trajectory:)/;

interface Test {
  description?: string;
  vars?: Record<string, unknown>;
  metadata?: { tags?: string | string[] };
  options?: Record<string, unknown>;
  assert?: unknown[];
  [key: string]: unknown;
}

interface Config {
  tests: Test[];
  defaultTest?: Test;
  evaluateOptions?: Record<string, unknown>;
  [key: string]: unknown;
}

interface Component {
  pass: boolean;
  reason?: string;
  assertion?: { type?: string; metric?: string; weight?: number } | null;
  metadata?: { graderError?: boolean };
}

interface Row {
  testIdx: number;
  repeatGroupId?: string;
  prompt: { raw: string; label: string };
  provider: { id: string; label?: string };
  testCase: Test;
  vars: Record<string, unknown>;
  response?: {
    output?: unknown;
    cost?: number;
    cached?: boolean;
    metadata?: { toolCalls?: unknown };
  } | null;
  gradingResult?: { componentResults?: Component[] } | null;
  score: number;
  success: boolean;
  failureReason?: number;
  error?: string | null;
  namedScores?: Record<string, number>;
  cost?: number;
  latencyMs?: number;
  tokenUsage?: { completion?: number };
}

interface Stored {
  results: { results: Row[]; [key: string]: unknown };
  [key: string]: unknown;
}

interface Cell {
  name: string;
  arm: string;
  rows: Row[];
}

async function isDirectory(path: string): Promise<boolean> {
  return (await stat(path)).isDirectory();
}

/** A suite's config file, from itself or the directory holding it. */
async function findConfig(suite: string): Promise<string> {
  const path = resolve(suite);
  if (!(await isDirectory(path))) {
    return path;
  }
  for (const name of CONFIGS) {
    if (await Bun.file(join(path, name)).exists()) {
      return join(path, name);
    }
  }
  throw new Error(`${path} holds none of ${CONFIGS.join(", ")}`);
}

async function readConfig(path: string): Promise<Config> {
  if (!/\.(ya?ml|json)$/.test(path)) {
    throw new Error(`${path} is not a YAML or JSON promptfoo config`);
  }
  const config = Bun.YAML.parse(await Bun.file(path).text()) as Config | null;
  const inline = (test: unknown) => typeof test === "object" && test !== null;
  if (!Array.isArray(config?.tests) || !config.tests.every(inline)) {
    throw new Error(`${path} must list its tests inline`);
  }
  if (config.defaultTest !== undefined && !inline(config.defaultTest)) {
    throw new Error(`${path} must write its defaultTest inline`);
  }
  return config;
}

/** A test's description, the one identifier that a config and its stored runs share. */
function caseName(test: Test): string {
  if (!test.description) {
    throw new Error(`A test needs a description to name its case: ${JSON.stringify(test.vars)}`);
  }
  return test.description;
}

function testsByName(config: Config): Map<string, Test> {
  const tests = new Map<string, Test>();
  for (const test of config.tests) {
    const name = caseName(test);
    if (tests.has(name)) {
      throw new Error(`Two tests share the description ${name}, so their runs would pool`);
    }
    tests.set(name, test);
  }
  return tests;
}

/** A stored result file, from itself or the run directory holding it. */
async function resultFile(path: string): Promise<string> {
  const full = resolve(path);
  return (await isDirectory(full)) ? join(full, RESULT_FILE) : full;
}

async function readStored(path: string): Promise<Stored> {
  const stored = (await Bun.file(path).json()) as Partial<Stored> | null;
  const rows = stored?.results?.results;
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error(`${path} holds no promptfoo results`);
  }
  return stored as Stored;
}

/** Groups rows into `<case>/<arm>` cells, with each cell's runs in repeat order. */
function cellsOf({ results }: Stored): Cell[] {
  const cells = new Map<string, Cell>();
  const groups = new Map<string, string>();
  const providers = new Set<string>();
  // promptfoo writes rows as they finish. Each repeat has its own testIdx, in repeat order.
  for (const row of results.results.toSorted((a, b) => a.testIdx - b.testIdx)) {
    const name = caseName(row.testCase);
    const arm = ARMS.get(row.prompt.label);
    if (arm === undefined) {
      throw new Error(`Prompt ${row.prompt.label} maps to no arm. Add it to ARMS in adapter.ts`);
    }
    providers.add(row.provider.label || row.provider.id);
    const group = /^test-\d+/.exec(row.repeatGroupId ?? "")?.[0];
    if (group !== undefined && (groups.get(name) ?? group) !== group) {
      throw new Error(`Two tests share the description ${name}, so their runs would pool`);
    }
    if (group !== undefined) {
      groups.set(name, group);
    }
    const key = `${name}/${arm}`;
    const cell = cells.get(key) ?? { name, arm, rows: [] };
    cell.rows.push(row);
    cells.set(key, cell);
  }
  if (providers.size > 1) {
    throw new Error(
      `The result mixes providers (${[...providers].join(", ")}), whose runs would pool. Pass --filter-providers`,
    );
  }
  return [...cells.values()];
}

/**
 * Why a run has no verdict, or undefined for a graded one. A failed assertion also sets
 * `row.error`, so that field alone doesn't mean the run errored.
 */
function rowError(row: Row): string | undefined {
  if (row.failureReason === ERRORED || (row.gradingResult == null && row.error)) {
    return row.error || "promptfoo recorded an error without a message";
  }
  return undefined;
}

/** A run's verdicts, named by metric, or by assertion type for one without a metric. */
function gradersOf(row: Row) {
  const seen = new Map<string, number>();
  return (row.gradingResult?.componentResults ?? []).map((c) => {
    const base = c.assertion?.metric ?? c.assertion?.type ?? "assertion";
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const weight = c.assertion?.weight ?? 1;
    return {
      name: n === 1 ? base : `${base}#${n}`,
      passed: c.pass,
      weight,
      scored: weight > 0,
      // The tooling drops a run whose grader failed to run by this prefix.
      explanation: c.metadata?.graderError ? `grader threw: ${c.reason ?? ""}` : c.reason,
    };
  });
}

/** The cost a provider reported. promptfoo stores 0 for one that reports none. */
function costOf(row: Row): number | undefined {
  if (row.response?.cached) {
    return undefined;
  }
  return row.response?.cost ?? (row.cost || undefined);
}

function runOf(row: Row) {
  const error = rowError(row);
  if (error !== undefined) {
    return { score: null, graders: [], error, costUsd: costOf(row) };
  }
  const graders = gradersOf(row);
  // promptfoo passes a test that has no assertions, which is not a score.
  return { score: graders.length > 0 ? row.score : null, graders, costUsd: costOf(row) };
}

function replyOf(row: Row): string | undefined {
  const output = row.response?.output;
  if (output == null) {
    return undefined;
  }
  return typeof output === "string" ? output : JSON.stringify(output);
}

function measure(row: Row): Measured {
  if (rowError(row) !== undefined) {
    return {};
  }
  const cached = row.response?.cached === true;
  return {
    words: replyOf(row)?.split(/\s+/).filter(Boolean).length,
    seconds: cached || row.latencyMs === undefined ? undefined : row.latencyMs / 1000,
    // promptfoo stores 0 for a provider that reports no usage.
    tokens: row.tokenUsage?.completion || undefined,
    cost: costOf(row),
  };
}

/** The tool calls an agent provider records in its response metadata, as `<tool> <target>`. */
function callsOf(row: Row): string[] {
  const calls = row.response?.metadata?.toolCalls;
  if (!Array.isArray(calls)) {
    return [];
  }
  return calls.flatMap((call: { name?: string; input?: Record<string, unknown> } | null) => {
    if (call?.name === undefined) {
      return [];
    }
    const target = call.input?.file_path ?? call.input?.skill;
    return [typeof target === "string" ? `${call.name} ${target}` : call.name];
  });
}

/**
 * Copies the repo's working tree to a temp directory and hands `fn` the suite's place in it, so
 * a run can change files without touching the user's. Stored runs stay out, and installed
 * packages are linked.
 */
async function withStaged<T>(
  suiteDir: string,
  fn: (staged: { root: string; dir: string; repo: string }) => Promise<T>,
): Promise<T> {
  const real = await realpath(suiteDir);
  const top = await $`git -C ${real} rev-parse --show-toplevel`.quiet().nothrow();
  const repo = top.exitCode === 0 ? top.stdout.toString().trim() : real;
  const root = await mkdtemp(join(tmpdir(), "promptfoo-suite-"));
  try {
    const modules: string[] = [];
    await cp(repo, root, {
      recursive: true,
      verbatimSymlinks: true,
      filter: async (path) => {
        if (basename(path) === "node_modules") {
          modules.push(path);
          return false;
        }
        if (basename(path) === ".git" || path === join(real, "runs")) {
          return false;
        }
        const info = await lstat(path);
        return info.isFile() || info.isDirectory() || info.isSymbolicLink();
      },
    });
    await Promise.all(modules.map((path) => symlink(path, join(root, relative(repo, path)))));
    return await fn({ root, dir: join(root, relative(repo, real)), repo });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

/** Overwrites the staged artifacts with their contents at a git ref. */
async function checkoutArtifacts(suiteDir: string, ref: string, dir: string): Promise<void> {
  for (const path of ARTIFACTS) {
    const shown = await $`git -C ${suiteDir} show --end-of-options ${`${ref}:./${path}`}`
      .quiet()
      .nothrow();
    if (shown.exitCode !== 0) {
      throw new Error(`Cannot read ${path} at ${ref}: ${shown.stderr.toString().trim()}`);
    }
    await Bun.write(join(dir, path), shown.stdout);
  }
}

/** Deletes repo paths from a staged tree, rejecting one that is missing or outside it. */
async function removeStaged(root: string, repo: string, paths: string[]): Promise<void> {
  for (const path of paths) {
    const rel = relative(repo, resolve(repo, path));
    if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) {
      throw new Error(`--remove ${path} is not a path inside the repo`);
    }
    // Without `force`, rm fails on a path that isn't there.
    await rm(join(root, rel), { recursive: true });
  }
}

/** Runs `promptfoo eval`, which fails only when it stored no result or broke off. */
async function promptfoo(
  cwd: string,
  output: string,
  args: string[],
  stdout: "inherit" | "ignore" = "inherit",
): Promise<void> {
  const proc = Bun.spawn(["promptfoo", "eval", "--output", output, ...args], {
    cwd,
    // Pinned, since a shell may override the code that a failed test exits with.
    env: { ...process.env, PROMPTFOO_FAILED_TEST_EXIT_CODE: String(TESTS_FAILED) },
    stdio: ["ignore", stdout, "inherit"],
  });
  const code = await proc.exited;
  if (code !== 0 && code !== TESTS_FAILED) {
    throw new Error(`promptfoo eval exited ${code}`);
  }
  if (!(await Bun.file(output).exists())) {
    throw new Error(`promptfoo eval exited ${code} without writing ${output}`);
  }
}

const PROVIDER = `import { readFileSync } from "node:fs";
const responses = JSON.parse(readFileSync(new URL("./rescore-responses.json", import.meta.url), "utf8"));
export default class Replay {
  id() { return "replay"; }
  async callApi(_prompt, context) { return responses[context.vars.rescoreKey]; }
}
`;

const omit = (from: Record<string, unknown> | undefined, keys: string[]) =>
  Object.fromEntries(Object.entries(from ?? {}).filter(([key]) => !keys.includes(key)));

/**
 * A test stripped of what would change or bypass a replayed reply: its own provider or prompt
 * choice, and the transforms, which the stored reply has already been through.
 */
function replayable(test: Test | undefined): Test {
  return {
    ...omit(test, ["provider", "providers", "providerOutput", "prompts"]),
    options: omit(test?.options, ["transform", "postprocess"]),
  };
}

/**
 * Grades stored rows with promptfoo under the current config, through a provider that returns
 * each row's stored response. Every row becomes one test on its current assertions, given the
 * prompt its session saw. Returns the graded rows in the order given.
 */
async function replay(configPath: string, config: Config, rows: [Row, Test][]): Promise<Row[]> {
  return withStaged(dirname(configPath), async ({ dir }) => {
    const defaults = replayable(config.defaultTest);
    const tests = rows.map(([row, test], i) => {
      const vars = { ...config.defaultTest?.vars, ...test.vars };
      // A list var expands to a test per value, and this row ran on one of them.
      const chosen = Object.keys(vars)
        .filter((key) => Array.isArray(vars[key]))
        .map((key) => [key, row.vars[key]]);
      return {
        ...replayable(test),
        vars: {
          ...test.vars,
          ...Object.fromEntries(chosen),
          rescoreKey: `row-${i}`,
          rescorePrompt: row.prompt.raw,
        },
      };
    });
    const replayConfig = {
      ...omit(config, ["scenarios", "outputPath", "commandLineOptions"]),
      prompts: ["{{rescorePrompt}}"],
      providers: ["file://rescore-provider.mjs"],
      defaultTest: defaults,
      tests,
      evaluateOptions: { ...config.evaluateOptions, repeat: 1 },
    };
    const responses = Object.fromEntries(
      rows.map(([row], i) => [`row-${i}`, { ...row.response, cached: false }]),
    );
    // The config sits in the suite's own directory so its relative file:// paths resolve.
    const path = join(dir, "rescore-config.json");
    const output = join(dir, "rescore-output.json");
    await Promise.all([
      Bun.write(path, JSON.stringify(replayConfig)),
      Bun.write(join(dir, "rescore-provider.mjs"), PROVIDER),
      Bun.write(join(dir, "rescore-responses.json"), JSON.stringify(responses)),
    ]);
    await promptfoo(dir, output, ["--config", path, "--no-write", "--no-share"], "ignore");

    const graded = new Map(
      (await readStored(output)).results.results.map((row) => [row.vars.rescoreKey, row]),
    );
    return rows.map(([row], i) => {
      const next = graded.get(`row-${i}`);
      const error = next === undefined ? "no result" : rowError(next);
      if (next === undefined || error !== undefined) {
        throw new Error(`Could not re-score a run of ${caseName(row.testCase)}: ${error}`);
      }
      const types = (next.gradingResult?.componentResults ?? []).map((c) => c.assertion?.type);
      const stuck = types.find((type) => type !== undefined && UNREPLAYABLE.test(type));
      if (stuck !== undefined) {
        throw new Error(
          `${caseName(row.testCase)} has a ${stuck} assertion, which needs a new run to score`,
        );
      }
      return next;
    });
  });
}

/** The verdicts that differ between two versions of a run, undefined for a dropped grader. */
function verdictChanges(before: Row, after: Row): [string, boolean | undefined][] {
  const was = new Map(gradersOf(before).map((g) => [g.name, g.passed]));
  const now = new Map(gradersOf(after).map((g) => [g.name, g.passed]));
  return [...new Set([...was.keys(), ...now.keys()])]
    .filter((name) => was.get(name) !== now.get(name))
    .map((name) => [name, now.get(name)]);
}

/** promptfoo: one `results.json` per run, whose rows hold each reply and its verdicts. */
const adapter: Adapter = {
  name: "promptfoo",

  async run(suite, { ref, label, remove = [], args }) {
    const config = await findConfig(suite);
    const suiteDir = dirname(config);
    const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
    const suffix = (label ?? ref)?.replaceAll("/", "-");
    const id = suffix === undefined ? stamp : `${stamp}-${suffix}`;
    const output = join(suiteDir, "runs", id, RESULT_FILE);
    // A cached reply would repeat an earlier run's instead of sampling a new one.
    const evaluate = (dir: string) =>
      promptfoo(dir, output, ["--config", join(dir, basename(config)), "--no-cache", ...args]);

    if (ref === undefined && remove.length === 0) {
      await evaluate(suiteDir);
    } else {
      await withStaged(suiteDir, async ({ root, dir, repo }) => {
        if (ref !== undefined) {
          await checkoutArtifacts(suiteDir, ref, dir);
        }
        await removeStaged(root, repo, remove);
        await evaluate(dir);
      });
    }

    const rows = (await readStored(output)).results.results;
    const errors = rows.flatMap((row) => rowError(row) ?? []);
    if (errors.length === rows.length) {
      throw new Error(`Every run errored, the first with: ${errors[0]}\nResults in ${output}`);
    }
    if (errors.length > 0) {
      console.error(`${errors.length} of ${rows.length} runs errored, and compare.ts leaves them out`);
    }
    return output;
  },

  async read(path) {
    const cells = cellsOf(await readStored(await resultFile(path)));
    const cases = new Map<string, Loaded["result"]["cases"][number]>();
    for (const { name, arm, rows } of cells) {
      const found = cases.get(name) ?? { name, arms: {} };
      found.arms[arm] = rows.map(runOf);
      cases.set(name, found);
    }
    return {
      result: { cases: [...cases.values()] },
      measured: new Map(cells.map((c) => [`${c.name}/${c.arm}`, c.rows.map(measure)])),
    };
  },

  async tags(suite) {
    const config = await readConfig(await findConfig(suite));
    return new Map(
      [...testsByName(config)].map(([name, test]) => {
        const tags = { ...config.defaultTest?.metadata, ...test.metadata }.tags ?? [];
        return [name, [tags].flat()];
      }),
    );
  },

  async rescore(suite, path) {
    const configPath = await findConfig(suite);
    const config = await readConfig(configPath);
    const current = testsByName(config);
    const file = await resultFile(path);
    const stored = await readStored(file);
    const runs = cellsOf(stored).flatMap(({ name, arm, rows }) =>
      rows.map((row, n) => ({ name, row, run: `${name}-${arm}-${n}` })),
    );
    // An errored run has no reply to grade, and a case that left the suite keeps its verdicts.
    const gradable = runs.flatMap((r) => {
      const test = current.get(r.name);
      return test === undefined || rowError(r.row) !== undefined ? [] : [{ ...r, test }];
    });
    if (gradable.length === 0) {
      throw new Error(`${file} holds no graded run of a case in ${configPath}`);
    }
    const graded = await replay(
      configPath,
      config,
      gradable.map((r) => [r.row, r.test]),
    );

    const flips: Flip[] = [];
    const rescored = new Map<Row, Row>();
    for (const [i, { name, row, run }] of gradable.entries()) {
      const next = graded[i] as Row;
      for (const [grader, passed] of verdictChanges(row, next)) {
        flips.push({ grader: `${name}/${grader}`, run, passed });
      }
      rescored.set(row, {
        ...row,
        gradingResult: next.gradingResult,
        score: next.score,
        success: next.success,
        failureReason: next.failureReason,
        error: next.error,
        namedScores: next.namedScores,
        testCase: { ...row.testCase, assert: next.testCase.assert },
      });
    }

    // These summarize the recorded verdicts, so a re-scored result drops them.
    const { prompts, ...rest } = omit(stored.results, ["stats", "repeatStability"]);
    const results = {
      ...rest,
      prompts: Array.isArray(prompts) ? prompts.map((p) => omit(p, ["metrics"])) : prompts,
      results: stored.results.results.map((row) => rescored.get(row) ?? row),
    };
    const dir = dirname(file);
    // `promptfoo eval --output results.json` leaves a result in the suite itself, not a run directory.
    const out =
      dir === dirname(configPath)
        ? join(dir, "runs", `${basename(file, ".json")}-regraded`, RESULT_FILE)
        : join(dirname(dir), `${basename(dir)}-regraded`, basename(file));
    await Bun.write(out, JSON.stringify({ ...stored, results }, null, 2));
    return { path: out, flips };
  },

  async traces(path) {
    const cells = cellsOf(await readStored(await resultFile(path)));
    return new Map(
      cells.map(({ name, arm, rows }) => [
        `${name}/${arm}`,
        rows.map((row): Transcript => ({ reply: replyOf(row), calls: callsOf(row) })),
      ]),
    );
  },

  // Every run's file is `results.json`, so its directory tells runs apart.
  label: (path) =>
    basename(path) === RESULT_FILE ? basename(dirname(resolve(path))) : basename(path, ".json"),
};

export default adapter;
