/**
 * The climb loop's adapter for this project's promptfoo evals. A suite is a directory holding
 * `promptfooconfig.yaml` (or the config's path), a case is a test's `description`, and the two
 * prompts are the `with` and `without` arms.
 *
 *   resolveAdapter("./adapter.ts")
 *
 * It imports only types from `./evals`, so it loads without that package's dependencies.
 */
import { existsSync, statSync } from "node:fs";
import { cp, mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import type { Adapter, Transcript } from "./evals/adapter";
import type { Flip } from "./evals/regrade";

/** Files under test, relative to the suite. `ref` swaps these and nothing else. */
const ARTIFACTS = ["prompt.txt"];
const ARMS: Record<string, "with" | "without"> = {
  "with-system-prompt": "with",
  "no-system-prompt": "without",
};
const CONFIG = "promptfooconfig.yaml";
const RESULT = "results.json";
const RUNS = "runs";
/** promptfoo's `failureReason` for a provider or harness error. 1 is a failed assertion. */
const ERRORED = 2;
/** Assertions that depend only on the output. Any other keeps its recorded verdict on rescore. */
const REPLAYABLE = new Set(
  [
    "equals contains icontains contains-any contains-all icontains-any icontains-all",
    "starts-with regex is-json contains-json is-xml contains-xml is-sql contains-sql",
    "javascript python ruby word-count levenshtein rouge-n bleu gleu",
  ].flatMap((line) => line.split(" ")),
);

interface Assertion {
  type?: string;
  metric?: string;
  weight?: number;
}

interface Component {
  pass: boolean;
  score?: number;
  reason?: string;
  assertion?: Assertion;
}

interface Row {
  testIdx: number;
  repeatIndex?: number;
  repeatGroupId?: string;
  testCase: { description?: string; assert?: unknown };
  prompt: { label: string };
  provider?: { id?: string; label?: string };
  response?: {
    output?: unknown;
    tokenUsage?: { completion?: number };
    metadata?: { toolCalls?: { name: string; input?: Record<string, unknown> }[] };
  };
  failureReason?: number;
  error?: string | null;
  score: number;
  success: boolean;
  cost?: number;
  latencyMs?: number;
  namedScores?: unknown;
  gradingResult?: { componentResults?: Component[] } | null;
}

interface Stored {
  results: { results: Row[]; prompts?: unknown; stats?: unknown; repeatStability?: unknown };
}

interface Test {
  description?: string;
  metadata?: { tags?: string[] };
  vars?: Record<string, unknown>;
  assert?: Assertion[];
  options?: Record<string, unknown>;
  [key: string]: unknown;
}

interface Config {
  tests?: unknown;
  scenarios?: unknown;
  defaultTest?: Test;
  [key: string]: unknown;
}

function configPath(suite: string): string {
  const path = resolve(suite);
  const file = existsSync(path) && statSync(path).isDirectory() ? join(path, CONFIG) : path;
  if (!existsSync(file)) {
    throw new Error(`No promptfoo config at ${file}`);
  }
  return file;
}

const resultFile = (path: string) => (path.endsWith(".json") ? path : join(path, RESULT));

/** The config's tests by name, with `defaultTest` merged in the way promptfoo merges it. */
async function loadSuite(suite: string): Promise<{ config: Config; tests: Map<string, Test> }> {
  const file = configPath(suite);
  const config = Bun.YAML.parse(await Bun.file(file).text()) as Config;
  const base = config.defaultTest ?? {};
  if (!Array.isArray(config.tests) || config.scenarios !== undefined || typeof base !== "object") {
    throw new Error(`${file}: the adapter reads only inline tests and defaultTest`);
  }
  const tests = new Map<string, Test>();
  for (const test of config.tests as Test[]) {
    const name = test.description;
    if (typeof name !== "string" || tests.has(name)) {
      throw new Error(`${file}: every test needs its own inline description, got ${name}`);
    }
    tests.set(name, {
      ...base,
      ...test,
      metadata: { ...base.metadata, ...test.metadata },
      vars: { ...base.vars, ...test.vars },
      options: { ...base.options, ...test.options },
      assert: [...(base.assert ?? []), ...(test.assert ?? [])],
    });
  }
  return { config, tests };
}

async function readStored(path: string): Promise<Stored> {
  const stored = (await Bun.file(resultFile(path)).json()) as Stored;
  if (!Array.isArray(stored.results?.results) || stored.results.results.length === 0) {
    throw new Error(`${resultFile(path)} holds no promptfoo result rows`);
  }
  return stored;
}

/** Rows by case and arm, each list in repeat order. */
function cells(rows: Row[]): { name: string; arm: string; rows: Row[] }[] {
  const found = new Map<string, { name: string; arm: string; rows: Row[] }>();
  const origins = new Map<string, string>();
  for (const row of rows) {
    const name = row.testCase.description;
    const arm = ARMS[row.prompt.label];
    if (name === undefined || arm === undefined) {
      throw new Error(`Unknown case or prompt label in result: ${name}, ${row.prompt.label}`);
    }
    const key = `${name}/${arm}`;
    // Two providers, or two var sets under one description, would pool as repeats of one cell.
    const group = row.repeatGroupId?.replace(/^test-\d+-/, "") ?? "";
    const origin = JSON.stringify([row.provider?.id, row.provider?.label, group]);
    if ((origins.get(key) ?? origin) !== origin) {
      throw new Error(`${key} mixes providers or var sets, which the adapter cannot tell apart`);
    }
    origins.set(key, origin);
    const cell = found.get(key) ?? { name, arm, rows: [] };
    cell.rows.push(row);
    found.set(key, cell);
  }
  for (const cell of found.values()) {
    cell.rows.sort((a, b) => (a.repeatIndex ?? 0) - (b.repeatIndex ?? 0) || a.testIdx - b.testIdx);
  }
  return [...found.values()];
}

/** Each assertion's grader name: its metric or type, numbered when a test repeats one. */
function graderNames(assertions: (Assertion | undefined)[]): string[] {
  const seen = new Map<string, number>();
  return assertions.map((a) => {
    const base = a?.metric ?? a?.type ?? "assert";
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}#${count}`;
  });
}

function components(row: Row): Map<string, Component> {
  const list = row.gradingResult?.componentResults ?? [];
  const names = graderNames(list.map((c) => c.assertion));
  return new Map(list.map((c, i) => [names[i] as string, c]));
}

const errorOf = (row: Row) =>
  row.failureReason === ERRORED ? (row.error ?? "errored without a message") : undefined;

const replyOf = (row: Row) => {
  const output = row.response?.output;
  return output === undefined || typeof output === "string" ? output : JSON.stringify(output);
};

/** A count or cost of 0 is what a provider that reports none records, so it reads as absent. */
const reported = (value: number | undefined) =>
  value === undefined || value === 0 ? undefined : value;

function toRun(row: Row) {
  const error = errorOf(row);
  return {
    score: error === undefined ? row.score : null,
    error: error ?? null,
    costUsd: reported(row.cost),
    graders: [...components(row)].map(([name, c]) => ({
      name,
      passed: c.pass,
      weight: c.assertion?.weight ?? 1,
      scored: c.assertion?.weight !== 0,
      explanation: c.reason,
    })),
  };
}

function toMeasured(row: Row) {
  return {
    words: replyOf(row)?.split(/\s+/).filter(Boolean).length,
    seconds: row.latencyMs === undefined ? undefined : row.latencyMs / 1000,
    tokens: reported(row.response?.tokenUsage?.completion),
    cost: reported(row.cost),
  };
}

function toTranscript(row: Row): Transcript {
  const calls = (row.response?.metadata?.toolCalls ?? []).map(({ name, input }) => {
    if (name === "Read" && typeof input?.file_path === "string") {
      return `Read ${input.file_path}`;
    }
    return name === "Skill" && typeof input?.skill === "string" ? `Skill ${input.skill}` : name;
  });
  return { reply: replyOf(row), calls };
}

async function git(dir: string, ...args: string[]): Promise<{ ok: boolean; out: Uint8Array }> {
  const proc = Bun.spawn(["git", "-C", dir, ...args], { stdout: "pipe", stderr: "ignore" });
  const out = new Uint8Array(await new Response(proc.stdout).arrayBuffer());
  return { ok: (await proc.exited) === 0, out };
}

/** Copies the suite's working tree, without stored runs, into an empty directory. */
async function stage(dir: string, into: string): Promise<void> {
  const listed = await git(dir, "ls-files", "-z", "-co", "--exclude-standard");
  if (!listed.ok) {
    throw new Error(`${dir} is not in a git repository`);
  }
  const files = new TextDecoder().decode(listed.out).split("\0");
  for (const file of files) {
    const source = join(dir, file);
    // Skips a tracked file since deleted, and anything that is not a file, such as a device node.
    if (file === "" || file.startsWith(`${RUNS}/`) || !existsSync(source)) {
      continue;
    }
    if (!statSync(source).isFile()) {
      continue;
    }
    await mkdir(dirname(join(into, file)), { recursive: true });
    await cp(source, join(into, file), { dereference: true });
  }
  // Ignored by git, but a provider may need them.
  for (const name of ["node_modules", ".env"]) {
    const source = join(dir, name);
    const real = existsSync(source) && (statSync(source).isFile() || statSync(source).isDirectory());
    if (real && !existsSync(join(into, name))) {
      await symlink(source, join(into, name));
    }
  }
}

async function withStage<T>(dir: string, use: (staged: string) => Promise<T>): Promise<T> {
  const staged = await mkdtemp(join(tmpdir(), "promptfoo-stage-"));
  try {
    await stage(dir, staged);
    return await use(staged);
  } finally {
    await rm(staged, { recursive: true, force: true });
  }
}

/** Runs `promptfoo eval` in a directory. Exit 100 means assertions failed, which is a result. */
async function evaluate(cwd: string, config: string, output: string, args: string[]) {
  const proc = Bun.spawn(
    ["promptfoo", "eval", "--config", config, "--output", output, "--no-cache", ...args],
    {
      cwd,
      env: { ...process.env, PROMPTFOO_FAILED_TEST_EXIT_CODE: "100" },
      stdio: ["inherit", "inherit", "inherit"],
    },
  );
  const code = await proc.exited;
  if ((code !== 0 && code !== 100) || !existsSync(output)) {
    throw new Error(`promptfoo eval exited ${code} without a usable result at ${output}`);
  }
}

/** Turns the climb tooling's `--case` globs into promptfoo's description filter. */
function harnessArgs(args: string[]): string[] {
  const globs: string[] = [];
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] as string;
    if (/^(-o|-c|--output|--config)(=|$)/.test(arg)) {
      throw new Error(`${arg} is set by the adapter`);
    }
    if (arg === "--case") {
      globs.push(args[++i] ?? "");
    } else if (arg.startsWith("--case=")) {
      globs.push(arg.slice("--case=".length));
    } else {
      rest.push(arg);
    }
  }
  if (globs.length === 0) {
    return rest;
  }
  const patterns = globs.map((g) =>
    g
      .replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replaceAll("*", ".*")
      .replaceAll("?", "."),
  );
  return [...rest, "--filter-pattern", `^(${patterns.join("|")})$`];
}

/** Applies `ref` and `remove` to a staged suite. */
async function swapArtifacts(
  dir: string,
  staged: string,
  ref: string | undefined,
  remove: string[],
): Promise<void> {
  if (ref !== undefined) {
    if (!(await git(dir, "rev-parse", "--verify", `${ref}^{commit}`)).ok) {
      throw new Error(`--ref ${ref} names no commit`);
    }
    for (const file of ARTIFACTS) {
      const shown = await git(dir, "show", `${ref}:./${file}`);
      if (shown.ok) {
        await Bun.write(join(staged, file), shown.out);
      } else {
        await rm(join(staged, file), { force: true });
      }
    }
  }
  const root = new TextDecoder().decode((await git(dir, "rev-parse", "--show-toplevel")).out).trim();
  for (const path of remove) {
    const target = relative(dir, resolve(root, path));
    if (target === "" || target.startsWith("..") || target === CONFIG) {
      throw new Error(`--remove ${path} is outside the suite or is the suite itself`);
    }
    if (!existsSync(join(staged, target))) {
      throw new Error(`--remove ${path} does not exist in the staged tree`);
    }
    await rm(join(staged, target), { recursive: true });
  }
}

/** Grades stored outputs under the current assertions, through a provider that returns them. */
async function replay(dir: string, config: Config, rows: { row: Row; test: Test }[]) {
  const tests = rows.map(({ test }, i) => {
    if (test.options?.transform !== undefined || test.options?.postprocess !== undefined) {
      throw new Error("rescore cannot replay a test transform, which stored outputs already had");
    }
    if (test.assert?.some((a) => a.type === "assert-set")) {
      throw new Error("rescore does not support assert-set");
    }
    return {
      ...test,
      vars: { ...test.vars, __row: i },
      options: { ...test.options, disableVarExpansion: true },
      assert: test.assert?.filter((a) => REPLAYABLE.has(a.type?.replace(/^not-/, "") ?? "")),
    };
  });
  const responses = JSON.stringify(rows.map(({ row }) => ({ ...row.response, cached: false })));
  const { scenarios: _, outputPath: __, ...kept } = config;
  return withStage(dir, async (staged) => {
    await Bun.write(
      join(staged, "replay-provider.mjs"),
      `const responses = ${responses};
export default class Replay {
  id() { return "replay"; }
  callApi(prompt) { return Promise.resolve(responses[Number(prompt)]); }
}
`,
    );
    await Bun.write(
      join(staged, "replay.json"),
      JSON.stringify({
        ...kept,
        prompts: ["{{__row}}"],
        providers: ["file://replay-provider.mjs"],
        defaultTest: {},
        evaluateOptions: { maxConcurrency: 1 },
        sharing: false,
        tests,
      }),
    );
    const output = join(staged, "replayed.json");
    await evaluate(staged, "replay.json", output, ["--no-write"]);
    const replayed = (await readStored(output)).results.results;
    return rows.map((_, i) => {
      const row = replayed.find((r) => r.testIdx === i);
      if (row === undefined || errorOf(row) !== undefined) {
        throw new Error(`Replay of row ${i} failed: ${row?.error ?? "missing from the output"}`);
      }
      return row;
    });
  });
}

/** Rewrites a row with fresh verdicts, keeping the recorded ones replay cannot reproduce. */
function regradeRow(row: Row, test: Test, fresh: Row): void {
  const assertions = test.assert ?? [];
  const names = graderNames(assertions);
  const recorded = components(row);
  const replayed = [...(fresh.gradingResult?.componentResults ?? [])];
  let carried = false;
  const results = assertions.flatMap((assertion, i) => {
    if (REPLAYABLE.has(assertion.type?.replace(/^not-/, "") ?? "")) {
      const next = replayed.shift();
      return next === undefined ? [] : [{ ...next, assertion }];
    }
    const old = recorded.get(names[i] as string);
    carried ||= old !== undefined;
    return old === undefined ? [] : [{ ...old, assertion }];
  });
  let score = fresh.score;
  let success = fresh.success;
  if (carried) {
    const weight = (c: Component) => c.assertion?.weight ?? 1;
    const total = results.reduce((sum, c) => sum + weight(c), 0);
    const earned = results.reduce((sum, c) => sum + weight(c) * (c.score ?? Number(c.pass)), 0);
    score = total === 0 ? row.score : earned / total;
    success = results.every((c) => c.pass || weight(c) === 0);
  }
  const reason = results.find((c) => !c.pass)?.reason;
  Object.assign(row, {
    score,
    success,
    failureReason: success ? 0 : 1,
    error: success ? null : (reason ?? null),
    testCase: { ...row.testCase, assert: assertions },
    gradingResult: { pass: success, score, reason: reason ?? "", componentResults: results },
  });
  delete row.namedScores;
}

const adapter: Adapter = {
  name: "promptfoo",

  async run(suite, { ref, label, remove = [], args }) {
    const config = configPath(suite);
    const dir = dirname(config);
    const passed = harnessArgs(args);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const suffix = (label ?? ref)?.replaceAll("/", "-");
    const out = join(dir, RUNS, suffix === undefined ? stamp : `${stamp}-${suffix}`, RESULT);
    await withStage(dir, async (staged) => {
      await swapArtifacts(dir, staged, ref, remove);
      await mkdir(dirname(out), { recursive: true });
      await evaluate(staged, basename(config), out, ["--no-share", ...passed]);
    });
    const errored = (await readStored(out)).results.results.flatMap((row) => {
      const error = errorOf(row);
      return error === undefined
        ? []
        : [`  ${row.testCase.description}/${row.prompt.label}/${row.repeatIndex ?? 0}: ${error}`];
    });
    if (errored.length > 0) {
      throw new Error(
        [`${errored.length} runs errored, results in ${out}:`, ...errored].join("\n"),
      );
    }
    return out;
  },

  async read(path) {
    const found = cells((await readStored(path)).results.results);
    const byName = Map.groupBy(found, (cell) => cell.name);
    return {
      result: {
        cases: [...byName].map(([name, list]) => ({
          name,
          arms: Object.fromEntries(list.map(({ arm, rows }) => [arm, rows.map(toRun)])),
        })),
      },
      measured: new Map(found.map((c) => [`${c.name}/${c.arm}`, c.rows.map(toMeasured)])),
    };
  },

  async tags(suite) {
    const { tests } = await loadSuite(suite);
    return new Map([...tests].map(([name, test]) => [name, test.metadata?.tags ?? []]));
  },

  async rescore(suite, path) {
    const { config, tests } = await loadSuite(suite);
    const stored = await readStored(path);
    const found = cells(stored.results.results);
    // Errored rows have nothing to grade, and a case gone from the suite keeps its verdicts.
    const targets = found.flatMap(({ name, arm, rows }) => {
      const test = tests.get(name);
      return rows.flatMap((row, n) =>
        test === undefined || errorOf(row) !== undefined ? [] : [{ name, arm, n, row, test }],
      );
    });
    const fresh = await replay(dirname(configPath(suite)), config, targets);
    const flips: Flip[] = targets.flatMap(({ name, arm, n, row, test }, i) => {
      const before = components(row);
      regradeRow(row, test, fresh[i] as Row);
      const after = components(row);
      return [...new Set([...before.keys(), ...after.keys()])]
        .filter((grader) => before.get(grader)?.pass !== after.get(grader)?.pass)
        .map((grader) => ({
          grader: `${name}/${grader}`,
          run: `${name}-${arm}-${n}`,
          passed: after.get(grader)?.pass,
        }));
    });
    // promptfoo's own aggregates summarize the old verdicts.
    delete stored.results.prompts;
    delete stored.results.stats;
    delete stored.results.repeatStability;
    const out = `${dirname(resultFile(resolve(path)))}-regraded`;
    await Bun.write(join(out, RESULT), JSON.stringify(stored, null, 2));
    return { path: join(out, RESULT), flips };
  },

  async traces(path) {
    const found = cells((await readStored(path)).results.results);
    return new Map(found.map((c) => [`${c.name}/${c.arm}`, c.rows.map(toTranscript)]));
  },

  label: (path) => basename(dirname(resultFile(path))),
};

export default adapter;
