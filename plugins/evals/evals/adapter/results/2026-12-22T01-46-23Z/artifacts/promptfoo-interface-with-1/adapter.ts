/**
 * The promptfoo side of the climb loop. Pass it as `--adapter ./adapter.ts`.
 *
 * - A suite is a directory holding `promptfooconfig.yaml`, or a config file's path.
 * - The artifacts under test are the `file://` prompts and `defaultTest.vars`. `--ref` and
 *   `--remove` apply to those alone. Everything else is read from the working tree, so every
 *   ref is graded by the same tests.
 * - A case is a test's `description`. The `with` arm is the prompt whose template uses an
 *   artifact var, and `without` is the other one.
 *
 * Runtime imports are Bun and Node built-ins only. The `./evals` imports are types.
 */
import { existsSync, statSync } from "node:fs";
import { cp, lstat, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { $, YAML } from "bun";
import type { Adapter, RunOptions, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";

const CONFIG = "promptfooconfig.yaml";
const RESULT = "results.json";
/** promptfoo's exit code when a test fails, which is a finished run. */
const TESTS_FAILED = 100;
/** `failureReason` of a row whose provider or grader errored, as opposed to a failed assertion. */
const ERRORED = 2;
/** Assertion types that call a model. Re-scoring keeps their recorded verdicts. */
const MODEL_GRADED =
  /^(not-)?(llm-rubric|g-eval|factuality|model-graded-.+|answer-relevance|context-.+|similar(:.+)?|moderation|classifier)$/;

interface Assertion {
  type: string;
  value?: unknown;
  metric?: string;
  weight?: number;
  threshold?: number;
  transform?: unknown;
}

interface Test {
  description?: string;
  vars?: Record<string, unknown>;
  assert?: Assertion[];
  threshold?: number;
  metadata?: { tags?: string[] };
  options?: { transform?: unknown; postprocess?: unknown };
}

interface Config {
  prompts?: unknown;
  defaultTest?: Test;
  tests?: unknown;
}

interface Component {
  pass: boolean;
  score: number;
  reason?: string;
  assertion?: Assertion | null;
}

interface Row {
  testIdx: number;
  promptIdx: number;
  repeatIndex?: number;
  /** `test-<n>-vars-<m>`, shared by a test's repeats, each of which has its own `testIdx`. */
  repeatGroupId?: string;
  success: boolean;
  score: number;
  failureReason?: number;
  error?: string | null;
  cost?: number;
  latencyMs?: number;
  namedScores?: Record<string, number>;
  testCase: Test;
  vars?: Record<string, unknown>;
  prompt: { raw: string; label?: string };
  provider: { id: string; label?: string };
  response?: { output?: unknown; tokenUsage?: { total?: number; completion?: number } };
  gradingResult?: {
    pass: boolean;
    score: number;
    reason?: string;
    namedScores?: Record<string, number>;
    componentResults?: Component[];
  } | null;
}

interface Stored {
  results: {
    prompts: { raw: string; label?: string; metrics?: unknown }[];
    results: Row[];
    stats?: Record<string, unknown>;
  };
  config: Config;
  repeatStability?: unknown;
}

function configPath(suite: string): string {
  const path = resolve(suite);
  return existsSync(path) && statSync(path).isDirectory() ? join(path, CONFIG) : path;
}

async function readConfig(path: string): Promise<Config> {
  return YAML.parse(await Bun.file(path).text()) as Config;
}

/** A results file, from itself or the directory holding it. */
function resultFile(path: string): string {
  return path.endsWith(".json") ? path : join(path, RESULT);
}

async function readStored(path: string): Promise<Stored> {
  const stored = (await Bun.file(resultFile(path)).json()) as Stored;
  if (!Array.isArray(stored.results?.results) || !Array.isArray(stored.results.prompts)) {
    throw new Error(`${resultFile(path)} is not a promptfoo JSON result`);
  }
  return stored;
}

const isFileRef = (v: unknown): v is string => typeof v === "string" && v.startsWith("file://");

function artifactVars(config: Config): string[] {
  return Object.entries(config.defaultTest?.vars ?? {})
    .filter(([, v]) => isFileRef(v))
    .map(([k]) => k);
}

/** The artifact files a config reads, as written after `file://`. */
function artifactRefs(config: Config): string[] {
  const prompts = [config.prompts ?? []]
    .flat()
    .map((p: unknown) => (typeof p === "string" ? p : (p as { raw?: unknown; id?: unknown })));
  const refs = [
    ...prompts.map((p) => (typeof p === "string" ? p : (p.raw ?? p.id))),
    ...Object.values(config.defaultTest?.vars ?? {}),
  ];
  return refs.filter(isFileRef).map((r) => r.slice("file://".length));
}

/** The row's test in the config's list, which `testIdx` overshoots once tests repeat. */
function testIndex(row: Row): number {
  const match = /^test-(\d+)-/.exec(row.repeatGroupId ?? "");
  return match === null ? row.testIdx : Number(match[1]);
}

function caseName(test: Test, idx: number): string {
  return test.description ?? `test-${idx}`;
}

function armOf(stored: Stored, promptIdx: number): "with" | "without" {
  const prompt = stored.results.prompts[promptIdx];
  const vars = artifactVars(stored.config);
  if (vars.length > 0) {
    const uses = vars.some((v) => new RegExp(`\\{\\{\\s*${v}\\b`).test(prompt?.raw ?? ""));
    return uses ? "with" : "without";
  }
  return /^(no|without)([-_ ]|$)/i.test(prompt?.label ?? "") ? "without" : "with";
}

interface Cell {
  name: string;
  arm: "with" | "without";
  /** In repeat order. */
  rows: Row[];
}

/** A stored result's rows by `<case>/<arm>`, refusing any layout that would pool unlike runs. */
function cellsOf(stored: Stored): Map<string, Cell> {
  const rows = stored.results.results;
  if (rows.length === 0) {
    throw new Error("The result holds no runs");
  }
  if (new Set(rows.map((r) => `${r.provider.id} ${r.provider.label ?? ""}`)).size > 1) {
    throw new Error("The result has several providers, and a case and arm would pool them");
  }
  const cells = new Map<string, Cell>();
  const owners = new Map<string, string>();
  for (const row of rows) {
    const name = caseName(row.testCase, testIndex(row));
    const arm = armOf(stored, row.promptIdx);
    const key = `${name}/${arm}`;
    const owner = `${row.repeatGroupId ?? `test-${row.testIdx}`}, prompt ${row.promptIdx}`;
    if ((owners.get(key) ?? owner) !== owner) {
      throw new Error(`${owners.get(key)} and ${owner} both map to ${key}`);
    }
    owners.set(key, owner);
    const cell = cells.get(key) ?? { name, arm, rows: [] };
    cell.rows.push(row);
    cells.set(key, cell);
  }
  for (const cell of cells.values()) {
    cell.rows.sort((a, b) => (a.repeatIndex ?? 0) - (b.repeatIndex ?? 0));
  }
  return cells;
}

/** Grader names: the assertion's metric or type, numbered when a test repeats one. */
function names(assertions: (Assertion | null | undefined)[]): string[] {
  const seen = new Map<string, number>();
  return assertions.map((a) => {
    const base = a?.metric ?? a?.type ?? "assert";
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}#${n}`;
  });
}

function graders(row: Row) {
  const components = row.gradingResult?.componentResults ?? [];
  const named = names(components.map((c) => c.assertion));
  return components.map((c, i) => ({
    name: named[i] ?? "assert",
    passed: c.pass,
    weight: c.assertion?.weight ?? 1,
    explanation: c.reason ?? null,
  }));
}

const errorOf = (row: Row) =>
  row.failureReason === ERRORED ? (row.error ?? "errored") : undefined;

function replyOf(row: Row): string | undefined {
  const output = row.response?.output;
  if (output === undefined || output === null) {
    return undefined;
  }
  return typeof output === "string" ? output : JSON.stringify(output);
}

async function stage(
  config: string,
  { ref, remove = [] }: RunOptions,
  into: string,
): Promise<string> {
  const dir = dirname(config);
  const skip = new Set([".git", "node_modules", "runs", "results"]);
  await cp(dir, into, {
    recursive: true,
    filter: async (source) => {
      if (source === dir) {
        return true;
      }
      const stat = await lstat(source);
      // Sockets and device files can't be copied.
      return (
        !skip.has(basename(source)) &&
        (stat.isFile() || stat.isDirectory() || stat.isSymbolicLink())
      );
    },
  });
  if (existsSync(join(dir, "node_modules"))) {
    await symlink(join(dir, "node_modules"), join(into, "node_modules"));
  }
  const staged = join(into, basename(config));
  if (ref === undefined && remove.length === 0) {
    return staged;
  }

  const repo = (await $`git -C ${dir} rev-parse --show-toplevel`.text()).trim();
  // Git reports a resolved path, so the suite's is resolved the same way.
  const prefix = (await $`git -C ${dir} rev-parse --show-prefix`.text()).trim();
  const artifacts = artifactRefs(await readConfig(config)).map((path) => {
    const inSuite = relative(dir, resolve(dir, path));
    if (inSuite.startsWith("..") || isAbsolute(inSuite)) {
      throw new Error(`Artifact ${path} sits outside ${dir}, so it can't be staged`);
    }
    return { inSuite, inRepo: join(prefix, inSuite) };
  });
  if (artifacts.length === 0) {
    throw new Error(`${config} reads no file:// artifact, so --ref and --remove change nothing`);
  }
  if (ref !== undefined) {
    for (const { inSuite, inRepo } of artifacts) {
      const text = await $`git -C ${repo} show ${`${ref}:${inRepo}`}`.quiet().arrayBuffer();
      // Replace rather than write through a symlink into the working tree.
      await rm(join(into, inSuite), { force: true });
      await writeFile(join(into, inSuite), new Uint8Array(text));
    }
  }
  for (const path of remove) {
    const artifact = artifacts.find((a) => a.inRepo === join(path));
    if (artifact === undefined) {
      const known = artifacts.map((a) => a.inRepo).join(", ");
      throw new Error(`--remove ${path} is not an artifact under test (${known})`);
    }
    // The config still names the file, so removing it leaves it empty.
    await rm(join(into, artifact.inSuite), { force: true });
    await writeFile(join(into, artifact.inSuite), "");
  }
  return staged;
}

/** Turns `--case` globs into promptfoo's description filter and rejects what the adapter owns. */
function promptfooArgs(args: string[]): string[] {
  const cases: string[] = [];
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? "";
    if (/^(-o|-c|--output|--config)(=|$)/.test(arg)) {
      throw new Error(`${arg} is set by the adapter`);
    }
    if (arg.startsWith("--case=")) {
      cases.push(arg.slice("--case=".length));
    } else if (arg === "--case") {
      cases.push(args[++i] ?? "");
    } else {
      rest.push(arg);
    }
  }
  return cases.length === 0 ? rest : ["--filter-pattern", casePattern(cases), ...rest];
}

/** A regex matching whole descriptions against globs of `*` and `?`. */
function casePattern(globs: string[]): string {
  const source = globs.map((g) =>
    g
      .replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replaceAll("*", ".*")
      .replaceAll("?", "."),
  );
  return `^(?:${source.join("|")})$`;
}

async function testsOf(config: Config): Promise<Test[]> {
  const { tests } = config;
  if (!Array.isArray(tests) || tests.some((t) => typeof t !== "object" || t === null)) {
    throw new Error("The adapter reads tests listed inline in the config");
  }
  return tests as Test[];
}

function render(value: unknown, vars: Record<string, unknown>): unknown {
  if (Array.isArray(value)) {
    return value.map((v) => render(v, vars));
  }
  if (typeof value !== "string") {
    return value;
  }
  if (value.startsWith("file://")) {
    throw new Error(`Re-scoring can't load an assertion value from ${value}`);
  }
  const out = value.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => {
    const v = vars[name];
    if (v === undefined || isFileRef(v)) {
      throw new Error(`Re-scoring can't render {{${name}}} in an assertion`);
    }
    return String(v);
  });
  if (out.includes("{%") || out.includes("{{")) {
    throw new Error(`Re-scoring can't render the template in: ${value}`);
  }
  return out;
}

const list = (v: unknown) =>
  Array.isArray(v) ? v.map(String) : String(v).split(",").map((s) => s.trim());

const AsyncFunction = (async () => {}).constructor as new (
  ...args: string[]
) => (...args: unknown[]) => Promise<unknown>;

/** Grades one deterministic assertion as promptfoo does. Throws on a type it doesn't cover. */
async function grade(assertion: Assertion, output: unknown, row: Row): Promise<Component> {
  const inverse = assertion.type.startsWith("not-");
  const type = inverse ? assertion.type.slice("not-".length) : assertion.type;
  const vars = row.vars ?? row.testCase.vars ?? {};
  const text = typeof output === "string" ? output : JSON.stringify(output);
  const done = (found: boolean, score = found ? 1 : 0): Component => {
    const pass = found !== inverse;
    return {
      pass,
      score: inverse ? 1 - score : score,
      reason: pass ? "Assertion passed" : `Failed ${assertion.type}`,
      assertion,
    };
  };
  if (assertion.transform !== undefined) {
    throw new Error("Re-scoring doesn't apply assertion transforms");
  }
  if (type === "javascript") {
    const source = String(assertion.value);
    if (source.startsWith("file://")) {
      throw new Error(`Re-scoring can't load an assertion from ${source}`);
    }
    try {
      const body = source.trim().includes("\n") ? source : `return ${source}`;
      const context = { vars, test: row.testCase, prompt: row.prompt.raw };
      const value = await new AsyncFunction("output", "context", body)(output, context);
      if (typeof value === "boolean") {
        return done(value);
      }
      if (typeof value === "number") {
        const { threshold } = assertion;
        return done(threshold === undefined ? value > 0 : value >= threshold, value);
      }
      if (typeof value === "object" && value !== null && "pass" in value) {
        const result = value as { pass: boolean; score?: number };
        return done(result.pass, result.score);
      }
      throw new Error(`returned ${String(value)}`);
    } catch (e) {
      // The climb tooling reads this prefix as an errored run and leaves it out of the pool.
      return { pass: false, score: 0, reason: `grader threw: ${String(e)}`, assertion };
    }
  }
  const value = render(assertion.value, vars);
  const lower = text.toLowerCase();
  switch (type) {
    case "contains":
      return done(text.includes(String(value)));
    case "icontains":
      return done(lower.includes(String(value).toLowerCase()));
    case "contains-any":
      return done(list(value).some((v) => text.includes(v)));
    case "contains-all":
      return done(list(value).every((v) => text.includes(v)));
    case "icontains-any":
      return done(list(value).some((v) => lower.includes(v.toLowerCase())));
    case "icontains-all":
      return done(list(value).every((v) => lower.includes(v.toLowerCase())));
    case "equals":
      return done(text === (typeof value === "string" ? value : JSON.stringify(value)));
    case "starts-with":
      return done(text.startsWith(String(value)));
    case "regex":
      return done(new RegExp(String(value)).test(text));
    default:
      throw new Error(`Re-scoring doesn't cover the ${assertion.type} assertion`);
  }
}

/** A row under the current test's assertions. An errored row keeps what it recorded. */
async function regradeRow(row: Row, test: Test, defaults: Test | undefined): Promise<Row> {
  if (errorOf(row) !== undefined || row.response?.output === undefined) {
    return row;
  }
  const options = { ...defaults?.options, ...test.options };
  if (options.transform !== undefined || options.postprocess !== undefined) {
    throw new Error("Re-scoring doesn't apply output transforms");
  }
  const assertions = [...(defaults?.assert ?? []), ...(test.assert ?? [])];
  const before = row.gradingResult?.componentResults ?? [];
  const recorded = new Map(names(before.map((c) => c.assertion)).map((n, i) => [n, before[i]]));
  const named = names(assertions);
  const graded = await Promise.all(
    assertions.map(async (a, i) => {
      if (!MODEL_GRADED.test(a.type)) {
        return grade(a, row.response?.output, row);
      }
      // A model-graded assertion added since the run has no verdict, so it is left out.
      const kept = recorded.get(named[i] ?? "");
      return kept === undefined ? undefined : { ...kept, assertion: a };
    }),
  );
  const components = graded.filter((c) => c !== undefined);
  const threshold = test.threshold ?? defaults?.threshold;
  const outcome = (cs: Component[]) =>
    JSON.stringify(
      cs.map((c) => [c.pass, c.score, c.assertion?.metric ?? c.assertion?.type, c.assertion?.weight]),
    );
  // Keeps promptfoo's own failure messages on a row whose verdicts and scores all stand.
  if (outcome(components) === outcome(before) && threshold === row.testCase.threshold) {
    return row;
  }
  const weight = (c: Component) => c.assertion?.weight ?? 1;
  const total = components.reduce((n, c) => n + weight(c), 0);
  const score = total === 0 ? 1 : components.reduce((n, c) => n + c.score * weight(c), 0) / total;
  const success =
    threshold === undefined
      ? components.every((c) => c.pass || weight(c) === 0)
      : score >= threshold;
  const metrics = new Map<string, { sum: number; weight: number }>();
  for (const c of components) {
    const metric = c.assertion?.metric;
    if (metric !== undefined) {
      const m = metrics.get(metric) ?? { sum: 0, weight: 0 };
      metrics.set(metric, { sum: m.sum + c.score * weight(c), weight: m.weight + weight(c) });
    }
  }
  const namedScores = Object.fromEntries(
    [...metrics].map(([k, m]) => [k, m.weight === 0 ? 0 : m.sum / m.weight]),
  );
  const namedScoreWeights = Object.fromEntries([...metrics].map(([k, m]) => [k, m.weight]));
  const reason = components.find((c) => !c.pass)?.reason ?? "All assertions passed";
  const { error: _, ...rest } = row;
  return {
    ...rest,
    ...(success ? {} : { error: reason }),
    success,
    score,
    failureReason: success ? 0 : 1,
    namedScores,
    testCase: { ...row.testCase, assert: test.assert },
    gradingResult: {
      ...row.gradingResult,
      pass: success,
      score,
      reason,
      namedScores,
      namedScoreWeights,
      componentResults: components,
    },
  };
}

const adapter: Adapter = {
  name: "promptfoo",

  async run(suite, options) {
    const config = configPath(suite);
    const args = promptfooArgs(options.args);
    const stamp = new Date().toISOString().replaceAll(":", "-").replace("Z", "");
    const suffix = (options.label ?? options.ref)?.replaceAll("/", "-");
    const out = join(
      dirname(config),
      "runs",
      suffix === undefined ? stamp : `${stamp}-${suffix}`,
      RESULT,
    );
    const temp = await mkdtemp(join(tmpdir(), "promptfoo-climb-"));
    let code: number;
    try {
      const staged = await stage(config, options, join(temp, "suite"));
      await mkdir(dirname(out), { recursive: true });
      // A cached reply would make every repeat and every later run identical.
      const command = ["promptfoo", "eval", "-c", staged, "--no-cache", "--no-share"];
      const proc = Bun.spawn([...command, ...args, "--output", out], {
        cwd: dirname(staged),
        env: { ...process.env },
        stdio: ["inherit", "inherit", "inherit"],
      });
      code = await proc.exited;
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
    if (!existsSync(out)) {
      throw new Error(`promptfoo eval exited ${code} without writing ${out}`);
    }
    const errors = [...cellsOf(await readStored(out))].flatMap(([key, { rows }]) =>
      rows.flatMap((row, n) => {
        const error = errorOf(row);
        return error === undefined ? [] : [`  ${key}/${n}: ${error}`];
      }),
    );
    if (errors.length > 0) {
      throw new Error(
        [`${errors.length} runs errored in ${out}, and compare.ts leaves them out:`, ...errors].join(
          "\n",
        ),
      );
    }
    if (code !== 0 && code !== TESTS_FAILED) {
      throw new Error(`promptfoo eval exited ${code}, results in ${out}`);
    }
    return out;
  },

  async read(path) {
    const cases = new Map<string, Record<string, unknown[]>>();
    const measured: Loaded["measured"] = new Map();
    for (const [key, { name, arm, rows }] of cellsOf(await readStored(path))) {
      const arms = cases.get(name) ?? {};
      arms[arm] = rows.map((row) => ({
        score: errorOf(row) === undefined ? row.score : null,
        graders: graders(row),
        error: errorOf(row) ?? null,
        costUsd: row.cost ?? null,
      }));
      cases.set(name, arms);
      measured.set(
        key,
        rows.map((row) => {
          const reply = replyOf(row);
          const usage = row.response?.tokenUsage;
          return {
            words: reply?.split(/\s+/).filter(Boolean).length,
            seconds: row.latencyMs === undefined ? undefined : row.latencyMs / 1000,
            // Zero total means the provider reported no usage.
            tokens: usage?.total ? usage.completion : undefined,
            cost: row.cost,
          };
        }),
      );
    }
    const result = { cases: [...cases].map(([name, arms]) => ({ name, arms })) };
    return { result: result as Loaded["result"], measured };
  },

  async tags(suite) {
    const config = await readConfig(configPath(suite));
    const shared = config.defaultTest?.metadata?.tags ?? [];
    return new Map(
      (await testsOf(config)).map((test, i) => [
        caseName(test, i),
        [...new Set([...shared, ...(test.metadata?.tags ?? [])])],
      ]),
    );
  },

  async rescore(suite, path) {
    const source = resultFile(path);
    const stored = await readStored(source);
    const config = await readConfig(configPath(suite));
    const tests = new Map((await testsOf(config)).map((t, i) => [caseName(t, i), t]));
    const flips: Flip[] = [];
    const replaced = new Map<Row, Row>();
    for (const { name, arm, rows } of cellsOf(stored).values()) {
      const test = tests.get(name);
      // A case missing from the suite would otherwise drop every grader.
      if (test === undefined) {
        continue;
      }
      for (const [n, row] of rows.entries()) {
        const next = await regradeRow(row, test, config.defaultTest);
        replaced.set(row, next);
        const was = new Map(graders(row).map((g) => [g.name, g.passed]));
        const now = new Map(graders(next).map((g) => [g.name, g.passed]));
        for (const grader of new Set([...was.keys(), ...now.keys()])) {
          if (was.get(grader) !== now.get(grader)) {
            flips.push({
              grader: `${name}/${grader}`,
              run: `${name}-${arm}-${n}`,
              passed: now.get(grader),
            });
          }
        }
      }
    }
    const rows = stored.results.results.map((row) => replaced.get(row) ?? row);
    // Summaries of the recorded verdicts would be stale, so they are recounted or dropped.
    const { repeatStability: _, ...rest } = stored;
    const count = (pick: (row: Row) => boolean) => rows.filter(pick).length;
    const out = join(`${dirname(resolve(source))}-regraded`, basename(source));
    await mkdir(dirname(out), { recursive: true });
    await Bun.write(
      out,
      JSON.stringify(
        {
          ...rest,
          results: {
            ...stored.results,
            prompts: stored.results.prompts.map(({ metrics: _m, ...p }) => p),
            results: rows,
            stats: {
              ...stored.results.stats,
              successes: count((r) => r.success),
              failures: count((r) => !r.success && errorOf(r) === undefined),
              errors: count((r) => errorOf(r) !== undefined),
            },
          },
        },
        null,
        2,
      ),
    );
    return { path: out, flips };
  },

  // The stored result keeps each reply and no transcript, so no run has tool calls to list.
  async traces(path) {
    return new Map<string, Transcript[]>(
      [...cellsOf(await readStored(path))].map(([key, { rows }]) => [
        key,
        rows.map((row) => ({ reply: replyOf(row), calls: [] })),
      ]),
    );
  },

  label: (path) => basename(dirname(resolve(resultFile(path)))),
};

export default adapter;
