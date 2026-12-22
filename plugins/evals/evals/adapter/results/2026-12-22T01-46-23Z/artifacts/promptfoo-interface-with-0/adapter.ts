/**
 * The climb tooling's view of this promptfoo project. A suite is the directory holding
 * `promptfooconfig.yaml`, and a stored result is the JSON that `promptfoo eval --output` writes,
 * kept at `<suite>/runs/<run>/results.json`.
 *
 * Only Bun and Node built-ins are imported at runtime: nothing installs packages at this level.
 */
import { existsSync, statSync } from "node:fs";
import { cp, lstat, mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { $ } from "bun";
import type { Adapter, Transcript } from "./evals/adapter";
import type { Flip } from "./evals/regrade";
import type { Measured } from "./evals/trace";

/** The files under test, relative to the suite. Everything else comes from the working tree. */
const ARTIFACTS = ["prompt.txt"];
/** Prompt labels in the config, as the arm names the tooling compares. */
const ARMS: Record<string, string> = {
  "with-system-prompt": "with",
  "no-system-prompt": "without",
};
const RESULT_FILE = "results.json";
/** promptfoo's `failureReason` for a row that errored, as opposed to failing an assertion. */
const ERRORED = 2;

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
  metadata?: { tags?: string | string[] };
  assert?: Assertion[];
  threshold?: number;
  options?: { transform?: unknown; postprocess?: unknown; disableDefaultAsserts?: boolean };
}
interface Config {
  defaultTest?: Test;
  tests: Test[];
}
interface Component {
  pass: boolean;
  score: number;
  reason?: string;
  assertion?: Assertion;
}
interface Row {
  testCase: Test;
  prompt: { label: string; raw?: string };
  provider: { id: string };
  vars?: Record<string, unknown>;
  repeatIndex?: number;
  response?: { output?: unknown };
  gradingResult?: { componentResults?: Component[]; [key: string]: unknown } | null;
  namedScores?: Record<string, number>;
  score: number;
  success: boolean;
  failureReason?: number;
  error?: string | null;
  cost?: number;
  latencyMs?: number;
  tokenUsage?: { total?: number; completion?: number };
}
interface Stored {
  results: {
    version: number;
    results: Row[];
    prompts?: { metrics?: unknown }[];
    stats?: unknown;
    repeatStability?: unknown;
  };
}

/** A suite argument, a directory or its config file, as both. */
function locate(suite: string): { dir: string; config: string } {
  const path = resolve(suite);
  return statSync(path).isDirectory()
    ? { dir: path, config: join(path, "promptfooconfig.yaml") }
    : { dir: dirname(path), config: path };
}

async function readConfig(path: string): Promise<Config> {
  const config = Bun.YAML.parse(await Bun.file(path).text()) as Config;
  if (!Array.isArray(config?.tests) || config.tests.some((t) => typeof t !== "object")) {
    throw new Error(`${path}: tests must be listed inline`);
  }
  return config;
}

function caseName(test: Test): string {
  if (!test.description) {
    throw new Error("Every test needs a description, which names its case");
  }
  return test.description;
}

const resultFile = (path: string) =>
  existsSync(path) && statSync(path).isDirectory() ? join(path, RESULT_FILE) : path;

async function readStored(path: string): Promise<Stored> {
  const stored = (await Bun.file(resultFile(path)).json()) as Stored;
  if (stored.results?.version !== 3 || !Array.isArray(stored.results.results)) {
    throw new Error(`${path} is not a version 3 promptfoo result`);
  }
  return stored;
}

/** Rows by case and arm, in repeat order, so a row's index is its run number. */
function cells(stored: Stored): { name: string; arm: string; rows: Row[] }[] {
  const out = new Map<string, { name: string; arm: string; rows: Row[] }>();
  const providers = new Set(stored.results.results.map((r) => r.provider.id));
  if (providers.size > 1) {
    throw new Error(`One provider per result, or arms would pool models: ${[...providers]}`);
  }
  for (const row of stored.results.results) {
    const name = caseName(row.testCase);
    const arm = ARMS[row.prompt.label];
    if (arm === undefined) {
      throw new Error(`Prompt label ${row.prompt.label} maps to no arm`);
    }
    const key = `${name}/${arm}`;
    const cell = out.get(key) ?? { name, arm, rows: [] };
    if (cell.rows.some((r) => r.repeatIndex === row.repeatIndex)) {
      throw new Error(`${key} repeats a run number: are two tests described alike?`);
    }
    cell.rows.push(row);
    out.set(key, cell);
  }
  for (const cell of out.values()) {
    cell.rows.sort((a, b) => (a.repeatIndex ?? 0) - (b.repeatIndex ?? 0));
  }
  return [...out.values()];
}

const errorOf = (row: Row) =>
  row.failureReason === ERRORED ? (row.error ?? "unknown error") : undefined;

function replyOf(row: Row): string | undefined {
  const output = row.response?.output;
  if (output === undefined || output === null) {
    return undefined;
  }
  return typeof output === "string" ? output : JSON.stringify(output);
}

/** Grader names for a list of assertions: the metric, else the type and value. */
function graderNames(assertions: (Assertion | undefined)[]): string[] {
  const seen = new Map<string, number>();
  return assertions.map((a, i) => {
    const base =
      a === undefined
        ? `assertion ${i}`
        : (a.metric ?? `${a.type} ${JSON.stringify(a.value) ?? ""}`.trim());
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base} #${n}`;
  });
}

function graders(row: Row) {
  const components = row.gradingResult?.componentResults ?? [];
  const names = graderNames(components.map((c) => c.assertion));
  return components.map((c, i) => {
    const weight = c.assertion?.weight ?? 1;
    return {
      name: names[i]!,
      passed: c.pass,
      weight,
      scored: weight > 0,
      explanation: c.reason,
    };
  });
}

function measure(row: Row): Measured {
  return {
    words: replyOf(row)?.split(/\s+/).filter(Boolean).length,
    seconds: row.latencyMs === undefined ? undefined : row.latencyMs / 1000,
    // A provider that reports no usage leaves zeros, which are not a measurement.
    tokens: row.tokenUsage?.total ? row.tokenUsage.completion : undefined,
    cost: row.cost,
  };
}

const TEXT_CHECKS: Record<string, (output: string, value: string) => boolean> = {
  contains: (o, v) => o.includes(v),
  icontains: (o, v) => o.toLowerCase().includes(v.toLowerCase()),
  equals: (o, v) => o === v,
  "starts-with": (o, v) => o.startsWith(v),
  regex: (o, v) => new RegExp(v).test(o),
};

/**
 * Grades one assertion the way promptfoo does, for the deterministic types this can reproduce.
 * Returns undefined for any other.
 */
async function grade(
  assertion: Assertion,
  row: Row,
  transformed: boolean,
): Promise<Component | undefined> {
  const negated = assertion.type.startsWith("not-");
  const type = negated ? assertion.type.slice("not-".length) : assertion.type;
  const check = TEXT_CHECKS[type];
  const { value } = assertion;
  if (
    transformed ||
    assertion.transform !== undefined ||
    (check === undefined && type !== "javascript") ||
    (typeof value !== "string" && typeof value !== "number") ||
    /^(file|package):|\{\{/.test(String(value))
  ) {
    return undefined;
  }
  const output = replyOf(row) ?? "";
  let pass: boolean;
  let score: number | undefined;
  let reason: string | undefined;
  if (check !== undefined) {
    pass = check(output, String(value)) !== negated;
  } else {
    try {
      const source = String(value).trimEnd();
      const body = source.includes("\n") ? source : `return ${source}`;
      const context = { vars: row.vars, prompt: row.prompt.raw, test: row.testCase };
      const got: unknown = await new Function("output", "context", body)(
        row.response?.output,
        context,
      );
      if (typeof got === "boolean") {
        pass = got !== negated;
      } else if (typeof got === "number") {
        const { threshold } = assertion;
        pass = (threshold === undefined ? got > 0 : got >= threshold) !== negated;
        score = negated ? 1 - got : got;
      } else if (typeof got === "object" && got !== null && "pass" in got) {
        pass = Boolean(got.pass) !== negated;
        score = "score" in got && !negated ? Number(got.score) : undefined;
      } else {
        throw new Error("Custom function must return a boolean, number, or grading result");
      }
    } catch (error) {
      pass = false;
      score = 0;
      reason = `Custom function threw: ${error}`;
    }
  }
  return {
    pass,
    score: score ?? Number(pass),
    reason: reason ?? (pass ? "Assertion passed" : `Failed ${assertion.type} (regraded)`),
    assertion,
  };
}

/** Re-grades a row in place against the current test, and returns the verdicts that changed. */
async function regradeRow(row: Row, test: Test, defaults: Test | undefined) {
  const inherited = test.options?.disableDefaultAsserts ? [] : (defaults?.assert ?? []);
  const assertions = [...inherited, ...(test.assert ?? [])];
  const options = { ...defaults?.options, ...test.options };
  const transformed = options.transform !== undefined || options.postprocess !== undefined;

  const old = row.gradingResult?.componentResults ?? [];
  const oldNames = graderNames(old.map((c) => c.assertion));
  const names = graderNames(assertions);
  const identity = (a: Assertion) => JSON.stringify([a.type, a.value, a.threshold]);

  const components = await Promise.all(
    assertions.map(async (assertion, i): Promise<Component> => {
      const fresh = await grade(assertion, row, transformed);
      if (fresh !== undefined) {
        return fresh;
      }
      // A verdict this can't reproduce, such as a judge's, stands while its assertion does.
      const recorded = old[oldNames.indexOf(names[i]!)];
      const codeFile =
        /javascript|python|ruby/.test(assertion.type) &&
        String(assertion.value).startsWith("file://");
      if (!codeFile && recorded?.assertion && identity(recorded.assertion) === identity(assertion)) {
        return { ...recorded, assertion };
      }
      throw new Error(
        `Cannot re-grade ${caseName(test)}/${names[i]} (${assertion.type}) here: run the eval again`,
      );
    }),
  );

  const weights = components.map((c) => c.assertion?.weight ?? 1);
  const total = weights.reduce((sum, w) => sum + w, 0);
  const score =
    total === 0 ? row.score : components.reduce((s, c, i) => s + c.score * weights[i]!, 0) / total;
  const threshold = test.threshold ?? defaults?.threshold;
  const success = threshold === undefined ? components.every((c) => c.pass) : score >= threshold;
  const reason = components.find((c) => !c.pass)?.reason ?? "All assertions passed";

  const named: Record<string, { sum: number; weight: number }> = {};
  for (const [i, c] of components.entries()) {
    const metric = c.assertion?.metric;
    if (metric !== undefined) {
      const entry = (named[metric] ??= { sum: 0, weight: 0 });
      entry.sum += c.score * weights[i]!;
      entry.weight += weights[i]!;
    }
  }
  const namedScores = Object.fromEntries(Object.entries(named).map(([k, v]) => [k, v.sum]));

  const was = new Map(old.map((c, i) => [oldNames[i]!, c.pass]));
  const now = new Map(components.map((c, i) => [names[i]!, c.pass]));
  const changed = [...new Set([...was.keys(), ...now.keys()])]
    .filter((name) => was.get(name) !== now.get(name))
    .map((name) => [name, now.get(name)] as const);

  Object.assign(row, {
    testCase: { ...row.testCase, ...test, assert: assertions },
    gradingResult: {
      ...row.gradingResult,
      pass: success,
      score,
      reason,
      namedScores,
      namedScoreWeights: Object.fromEntries(Object.entries(named).map(([k, v]) => [k, v.weight])),
      componentResults: components,
    },
    namedScores,
    score,
    success,
    failureReason: success ? 0 : 1,
    error: success ? undefined : reason,
  });
  return changed;
}

/** Copies the working-tree suite to a temp dir, with the artifacts read at `ref`. */
async function stage(dir: string, ref: string | undefined, remove: string[]): Promise<string> {
  const skip = new Set([".git", "node_modules", "runs"].map((p) => join(dir, p)));
  const root = await mkdtemp(join(tmpdir(), "promptfoo-climb-"));
  await cp(dir, root, {
    recursive: true,
    // Devices and sockets can't be copied, and are never inputs.
    filter: async (source) => {
      const stat = await lstat(source);
      return !skip.has(source) && (stat.isFile() || stat.isDirectory() || stat.isSymbolicLink());
    },
  });
  if (existsSync(join(dir, "node_modules"))) {
    await symlink(join(dir, "node_modules"), join(root, "node_modules"));
  }
  if (ref !== undefined) {
    for (const file of ARTIFACTS) {
      await Bun.write(join(root, file), await $`git -C ${dir} show ${`${ref}:./${file}`}`.arrayBuffer());
    }
  }
  if (remove.length > 0) {
    const repo = (await $`git -C ${dir} rev-parse --show-toplevel`.text()).trim();
    const prefix = (await $`git -C ${dir} rev-parse --show-prefix`.text()).trim();
    for (const path of remove) {
      const file = relative(join(repo, prefix), join(repo, path));
      if (!ARTIFACTS.includes(file)) {
        throw new Error(`--remove ${path} is not an artifact under test (${ARTIFACTS})`);
      }
      // The config reads it by path, so an empty file stands in for a deleted one.
      await Bun.write(join(root, file), "");
    }
  }
  return root;
}

/** Turns the tooling's `--case <glob>` into promptfoo's description filter. */
async function promptfooArgs(args: string[], config: string): Promise<string[]> {
  const globs: string[] = [];
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (/^(-o|--output|-c|--config)(=|$)/.test(arg)) {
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
  const patterns = globs.map((g) => new Bun.Glob(g));
  const names = (await readConfig(config)).tests
    .map(caseName)
    .filter((name) => patterns.some((p) => p.match(name)));
  if (names.length === 0) {
    throw new Error(`No case matches --case ${globs.join(", ")}`);
  }
  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return [...rest, "--filter-pattern", `^(${escaped.join("|")})$`];
}

const adapter: Adapter = {
  name: "promptfoo",

  async run(suite, { ref, label, remove = [], args }) {
    const { dir, config } = locate(suite);
    const passed = await promptfooArgs(args, config);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const suffix = label ?? ref;
    const name = suffix === undefined ? stamp : `${stamp}-${suffix.replaceAll("/", "-")}`;
    const output = join(dir, "runs", name, RESULT_FILE);
    const root = await stage(dir, ref, remove);
    try {
      await mkdir(dirname(output), { recursive: true });
      // A cached reply would pass for a fresh sample, so repeats and reruns would not vary.
      const proc = Bun.spawn(
        [
          "promptfoo",
          "eval",
          "--config",
          join(root, basename(config)),
          "--output",
          output,
          "--no-cache",
          "--no-share",
          ...passed,
        ],
        {
          cwd: root,
          // Failed assertions are results, so only a broken run exits nonzero.
          env: { ...process.env, PROMPTFOO_FAILED_TEST_EXIT_CODE: "0" },
          stdio: ["inherit", "inherit", "inherit"],
        },
      );
      const code = await proc.exited;
      if (code !== 0) {
        throw new Error(`promptfoo eval exited ${code}`);
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
    if (!(await Bun.file(output).exists())) {
      throw new Error(`promptfoo eval wrote no result at ${output}`);
    }
    const errors = cells(await readStored(output)).flatMap((c) =>
      c.rows.flatMap((row, n) => {
        const error = errorOf(row);
        return error === undefined ? [] : [`  ${c.name}/${c.arm}/${n}: ${error}`];
      }),
    );
    if (errors.length > 0) {
      throw new Error(
        [`${errors.length} runs errored, and compare.ts leaves them out of ${output}:`, ...errors]
          .join("\n"),
      );
    }
    return output;
  },

  async read(path) {
    const byCase = new Map<string, Record<string, object[]>>();
    const measured = new Map<string, Measured[]>();
    for (const { name, arm, rows } of cells(await readStored(path))) {
      const arms = byCase.get(name) ?? {};
      arms[arm] = rows.map((row) => ({
        score: errorOf(row) === undefined ? row.score : null,
        graders: graders(row),
        error: errorOf(row),
        costUsd: row.cost,
      }));
      byCase.set(name, arms);
      measured.set(`${name}/${arm}`, rows.map(measure));
    }
    const result = { cases: [...byCase].map(([name, arms]) => ({ name, arms })) };
    return { result: result as Awaited<ReturnType<Adapter["read"]>>["result"], measured };
  },

  async tags(suite) {
    const { tests, defaultTest } = await readConfig(locate(suite).config);
    return new Map(
      tests.map((t) => [
        caseName(t),
        [...new Set([defaultTest?.metadata?.tags ?? [], t.metadata?.tags ?? []].flat())],
      ]),
    );
  },

  async rescore(suite, path) {
    const { tests, defaultTest } = await readConfig(locate(suite).config);
    const byName = new Map(tests.map((t) => [caseName(t), t]));
    const stored = await readStored(path);
    const flips: Flip[] = [];
    for (const { name, arm, rows } of cells(stored)) {
      const test = byName.get(name);
      if (test === undefined) {
        continue;
      }
      for (const [n, row] of rows.entries()) {
        if (errorOf(row) !== undefined) {
          continue;
        }
        for (const [grader, passed] of await regradeRow(row, test, defaultTest)) {
          flips.push({ grader: `${name}/${grader}`, run: `${name}-${arm}-${n}`, passed });
        }
      }
    }
    // These summarize the recorded verdicts, so a re-scored result drops them.
    delete stored.results.stats;
    delete stored.results.repeatStability;
    for (const prompt of stored.results.prompts ?? []) {
      delete prompt.metrics;
    }
    const source = dirname(resolve(resultFile(path)));
    const out = join(`${source}-regraded`, RESULT_FILE);
    await Bun.write(out, JSON.stringify(stored, null, 2));
    return { path: out, flips };
  },

  async traces(path) {
    const out = new Map<string, Transcript[]>();
    for (const { name, arm, rows } of cells(await readStored(path))) {
      // The provider is a plain completion, so a run has a reply and no tool calls.
      out.set(
        `${name}/${arm}`,
        rows.map((row) => ({ reply: replyOf(row), calls: [] })),
      );
    }
    return out;
  },

  label: (path) => basename(dirname(resolve(resultFile(path)))),
};

export default adapter;
