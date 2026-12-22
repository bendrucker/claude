import { mkdirSync, mkdtempSync, statSync } from "node:fs";
import { cp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { $, YAML } from "bun";
// Types only: the tooling's own dependencies do not resolve from this directory.
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";

/** The file under test, relative to the suite. */
const ARTIFACT = "prompt.txt";
const CONFIG = "promptfooconfig.yaml";
/** Stored runs, one `<stamp>-<label>/results.json` each, relative to the suite. */
const RUNS = "runs";
const RESULT_FILE = "results.json";

/** Each prompt label in the config, as the arm it plays. */
const ARMS: Record<string, string> = {
  "with-system-prompt": "with",
  "no-system-prompt": "without",
};

/** promptfoo's `ResultFailureReason`: 0 passed, 1 failed an assertion, 2 errored. */
const ERRORED = 2;

interface Assertion {
  type: string;
  value?: unknown;
  metric?: string;
  weight?: number;
  threshold?: number;
  transform?: unknown;
}

interface Component {
  pass: boolean;
  score: number;
  reason?: string;
  assertion?: Assertion | null;
}

interface Row {
  testIdx: number;
  repeatGroupId?: string;
  provider?: { id?: string; label?: string };
  prompt: { raw: string; label: string };
  testCase: { description?: string; assert?: Assertion[]; threshold?: number };
  vars?: Record<string, unknown>;
  response?: {
    output?: unknown;
    cached?: boolean;
    cost?: number;
    tokenUsage?: { completion?: number };
  } | null;
  gradingResult?: { pass: boolean; score: number; componentResults?: Component[] } | null;
  success: boolean;
  score: number;
  /** Also set on a plain assertion failure, so `failureReason` tells the two apart. */
  error?: string | null;
  failureReason?: number;
  latencyMs?: number;
  cost?: number;
}

interface Stored {
  results: { results: Row[]; prompts?: { metrics?: unknown }[]; [key: string]: unknown };
}

interface Test {
  description?: string;
  metadata?: { tags?: string | string[] };
  assert?: Assertion[];
  threshold?: number;
}

interface Config {
  tests?: unknown;
  defaultTest?: unknown;
}

/** One case and arm's rows, in repeat order. Every operation numbers runs by this order. */
interface Cell {
  name: string;
  arm: string;
  rows: Row[];
}

/** A stored result's file, from itself or the directory holding it. */
const resultFile = (path: string) => (path.endsWith(".json") ? path : join(path, RESULT_FILE));

async function load(path: string): Promise<Stored> {
  const stored = (await Bun.file(resultFile(path)).json()) as Stored;
  if (!Array.isArray(stored.results?.results)) {
    throw new Error(`${path} is not a promptfoo JSON export: it has no results.results list`);
  }
  return stored;
}

function cells(stored: Stored): Cell[] {
  const out = new Map<string, Cell & { source: string }>();
  // Rows land in completion order under concurrency. Repeats of a test have rising `testIdx`.
  for (const row of stored.results.results.toSorted((a, b) => a.testIdx - b.testIdx)) {
    const name = row.testCase.description;
    if (name === undefined) {
      throw new Error(`Test ${row.testIdx} has no description, which names its case`);
    }
    const arm = ARMS[row.prompt.label];
    if (arm === undefined) {
      throw new Error(`Prompt "${row.prompt.label}" has no arm, add it to ARMS in adapter.ts`);
    }
    const key = `${name}/${arm}`;
    const source = JSON.stringify([row.repeatGroupId, row.provider?.id, row.provider?.label]);
    const cell = out.get(key) ?? { name, arm, rows: [], source };
    if (cell.source !== source) {
      throw new Error(`${key} mixes several tests or providers, which would pool as repeats`);
    }
    cell.rows.push(row);
    out.set(key, cell);
  }
  return [...out.values()];
}

/** Why a row never got graded, or undefined for a graded one, whether it passed or failed. */
function rowError(row: Row): string | undefined {
  return row.failureReason === ERRORED || row.gradingResult == null
    ? (row.error ?? "promptfoo stored no grading result")
    : undefined;
}

function reply(row: Row): string | undefined {
  const output = row.response?.output;
  if (output == null) {
    return undefined;
  }
  return typeof output === "string" ? output : JSON.stringify(output);
}

/** The provider's own cost. The row's `cost` falls back to 0 when the provider reports none. */
const cost = (row: Row) => row.response?.cost ?? (row.cost || undefined);

function measure(row: Row): Loaded["measured"] extends Map<string, (infer M)[]> ? M : never {
  if (rowError(row) !== undefined) {
    return {};
  }
  return {
    words: reply(row)?.split(/\s+/).filter(Boolean).length,
    seconds:
      row.latencyMs === undefined || row.response?.cached ? undefined : row.latencyMs / 1000,
    tokens: row.response?.tokenUsage?.completion,
    cost: cost(row),
  };
}

/** Grader names in assertion order: the metric, else the type, numbered when one repeats. */
function graderNames(assertions: (Assertion | null | undefined)[]): string[] {
  const seen = new Map<string, number>();
  return assertions.map((a) => {
    const name = a?.metric ?? a?.type ?? "assertion";
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return n === 1 ? name : `${name} #${n}`;
  });
}

/** A row's recorded verdicts by grader name. */
function verdicts(row: Row): Map<string, Component> {
  const components = row.gradingResult?.componentResults ?? [];
  const names = graderNames(components.map((c) => c.assertion));
  return new Map(components.map((c, i) => [names[i] ?? "", c]));
}

/** The suite's tests by case name, from the working tree's config. */
async function loadTests(suite: string): Promise<Map<string, Test>> {
  const path = join(suite, CONFIG);
  const config = YAML.parse(await Bun.file(path).text()) as Config;
  const { tests, defaultTest = {} } = config;
  if (!Array.isArray(tests) || tests.some((t) => typeof t !== "object" || t === null)) {
    throw new Error(`${path} loads tests from elsewhere, and this adapter reads inline ones only`);
  }
  if (typeof defaultTest !== "object" || defaultTest === null) {
    throw new Error(`${path} loads defaultTest from elsewhere, and this adapter reads it inline`);
  }
  const base = defaultTest as Test;
  const out = new Map<string, Test>();
  for (const test of tests as Test[]) {
    const name = test.description;
    if (name === undefined || out.has(name)) {
      throw new Error(`${path} needs a unique description on every test, found ${name}`);
    }
    out.set(name, {
      ...base,
      ...test,
      metadata: { ...base.metadata, ...test.metadata },
      assert: [...(base.assert ?? []), ...(test.assert ?? [])],
    });
  }
  return out;
}

const TEXT_CHECKS: Record<string, (text: string, value: string) => boolean> = {
  contains: (text, value) => text.includes(value),
  icontains: (text, value) => text.toLowerCase().includes(value.toLowerCase()),
  "starts-with": (text, value) => text.startsWith(value),
  regex: (text, value) => new RegExp(value).test(text),
};

/**
 * Grades a stored reply the way promptfoo does, or returns undefined for an assertion this
 * cannot evaluate: a judge, an external file, a template, or a type not listed here.
 */
async function grade(assertion: Assertion, row: Row): Promise<Component | undefined> {
  const { type, value, threshold, transform } = assertion;
  const text = reply(row) ?? "";
  if (typeof value !== "string" || transform !== undefined) {
    return undefined;
  }
  if (value.startsWith("file://") || value.includes("{{") || value.includes("{%")) {
    return undefined;
  }
  const done = (pass: boolean, score = Number(pass)): Component => ({
    pass,
    score,
    reason: pass ? "Assertion passed" : `Re-scored as failing ${type}: ${value}`,
    assertion,
  });

  if (type === "javascript") {
    // promptfoo wraps a one-line value as an expression and runs a longer one as a body.
    const body = value.includes("\n") ? value : `return ${value}`;
    const context = { vars: row.vars ?? {}, prompt: row.prompt.raw, test: row.testCase };
    const result: unknown = await new Function("output", "context", body)(
      row.response?.output,
      context,
    );
    if (typeof result === "boolean") {
      return done(result);
    }
    if (typeof result === "number") {
      return done(threshold === undefined ? result > 0 : result >= threshold, result);
    }
    const graded = result as Partial<Component> | null | undefined;
    if (typeof graded?.pass === "boolean") {
      return done(graded.pass, graded.score);
    }
    throw new Error(`javascript assertion returned no verdict: ${value}`);
  }

  const negated = type.startsWith("not-");
  const check = TEXT_CHECKS[negated ? type.slice("not-".length) : type];
  return check === undefined ? undefined : done(check(text, value) !== negated);
}

/** A row under its test's current assertions, or an error naming one that needs promptfoo. */
async function regradeRow(row: Row, test: Test): Promise<Row> {
  const assertions = test.assert ?? [];
  const names = graderNames(assertions);
  const recorded = verdicts(row);
  const components = await Promise.all(
    assertions.map(async (assertion, i): Promise<Component> => {
      const fresh = await grade(assertion, row);
      if (fresh !== undefined) {
        return fresh;
      }
      const name = names[i] ?? "";
      const old = recorded.get(name);
      // An unchanged definition keeps its verdict, but a file behind one may have changed.
      const external = JSON.stringify(assertion).includes("file://");
      if (old !== undefined && !external && Bun.deepEquals(old.assertion, assertion)) {
        return old;
      }
      throw new Error(
        `Cannot re-score ${test.description}/${name}: a new, changed, or file-backed "${assertion.type}" assertion needs a fresh promptfoo run`,
      );
    }),
  );
  const weight = (c: Component) => c.assertion?.weight ?? 1;
  const total = components.reduce((sum, c) => sum + weight(c), 0);
  const score =
    total === 0 ? 0 : components.reduce((sum, c) => sum + c.score * weight(c), 0) / total;
  const failed = components.find((c) => !c.pass && weight(c) > 0);
  const pass = test.threshold === undefined ? failed === undefined : score >= test.threshold;
  const reason = pass ? "All assertions passed" : (failed?.reason ?? "Score below threshold");
  // `namedScores` summarizes the recorded verdicts, so the re-scored row drops it.
  const { namedScores: _, error: __, ...rest } = row as Row & { namedScores?: unknown };
  return {
    ...rest,
    ...(pass ? {} : { error: reason }),
    testCase: { ...row.testCase, assert: assertions, threshold: test.threshold },
    gradingResult: { pass, score, reason, componentResults: components } as Row["gradingResult"],
    success: pass,
    score,
    failureReason: pass ? 0 : 1,
  };
}

/** Copies the suite's working tree to a temp directory, with the artifact as it stood at `ref`. */
async function stage(suite: string, ref: string | undefined): Promise<string> {
  const root = mkdtempSync(join(resolve(tmpdir()), "promptfoo-suite-"));
  try {
    const listed = await $`git ls-files -z --cached --others --exclude-standard`
      .cwd(suite)
      .quiet()
      .text();
    const files = [...new Set(listed.split("\0"))].filter((file) => {
      if (file === "" || file.startsWith(`${RUNS}/`)) {
        return false;
      }
      const stat = statSync(join(suite, file), { throwIfNoEntry: false });
      return stat !== undefined && (stat.isFile() || stat.isDirectory());
    });
    await Promise.all(
      files.map((file) =>
        cp(join(suite, file), join(root, file), { recursive: true, dereference: true }),
      ),
    );
    // Usually git-ignored, but the provider's imports and promptfoo's keys load from them.
    for (const name of ["node_modules", ".env"]) {
      const stat = statSync(join(suite, name), { throwIfNoEntry: false });
      const staged = statSync(join(root, name), { throwIfNoEntry: false });
      if (staged === undefined && (stat?.isFile() || stat?.isDirectory())) {
        await symlink(join(suite, name), join(root, name));
      }
    }
    if (ref !== undefined) {
      const artifact = await $`git show ${`${ref}:./${ARTIFACT}`}`.cwd(suite).quiet();
      await Bun.write(join(root, ARTIFACT), artifact.stdout);
    }
    return root;
  } catch (error) {
    await rm(root, { recursive: true, force: true });
    throw error;
  }
}

const adapter: Adapter = {
  name: "promptfoo",

  async run(suiteArg, { ref, label, remove = [], args }) {
    if (remove.length > 0) {
      throw new Error("--remove deletes staged plugin paths, and this suite loads no plugins");
    }
    const suite = resolve(suiteArg);
    const root = await stage(suite, ref);
    try {
      const stamp = new Date().toISOString().replaceAll(":", "-");
      const suffix = (label ?? ref)?.replaceAll("/", "-");
      const out = join(suite, RUNS, suffix === undefined ? stamp : `${stamp}-${suffix}`);
      mkdirSync(join(suite, RUNS), { recursive: true });
      mkdirSync(out);
      const path = join(out, RESULT_FILE);
      // A cached reply would pool as an independent run, so every invocation calls the provider.
      const proc = Bun.spawn(["promptfoo", "eval", "--output", path, "--no-cache", ...args], {
        cwd: root,
        env: process.env,
        stdio: ["inherit", "inherit", "inherit"],
      });
      const code = await proc.exited;
      // promptfoo exits 100 when any assertion fails, which the no-artifact arm expects.
      const failing = Number(process.env.PROMPTFOO_FAILED_TEST_EXIT_CODE ?? 100);
      if (code !== 0 && code !== failing) {
        throw new Error(`promptfoo eval exited ${code}, results in ${out}`);
      }
      if (!(await Bun.file(path).exists())) {
        throw new Error(`promptfoo eval exited ${code} without writing ${path}`);
      }
      const errors = cells(await load(path)).flatMap(({ name, arm, rows }) =>
        rows.flatMap((row, i) => {
          const error = rowError(row);
          return error === undefined ? [] : [`  ${name}/${arm}/${i}: ${error}`];
        }),
      );
      if (errors.length > 0) {
        throw new Error(
          [`${errors.length} runs errored, and compare.ts leaves them out of ${path}:`, ...errors].join(
            "\n",
          ),
        );
      }
      return path;
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  },

  async read(path) {
    const cases = new Map<string, Loaded["result"]["cases"][number]>();
    const measured: Loaded["measured"] = new Map();
    for (const { name, arm, rows } of cells(await load(path))) {
      const entry = cases.get(name) ?? { name, arms: {} };
      entry.arms[arm] = rows.map((row) => {
        const error = rowError(row);
        if (error !== undefined) {
          return { error, graders: [] };
        }
        return {
          score: row.score,
          costUsd: cost(row),
          graders: [...verdicts(row)].map(([grader, c]) => {
            const weight = c.assertion?.weight ?? 1;
            // promptfoo reports a zero-weight assertion without counting it.
            return { name: grader, passed: c.pass, weight, scored: weight > 0, explanation: c.reason };
          }),
        };
      });
      cases.set(name, entry);
      measured.set(`${name}/${arm}`, rows.map(measure));
    }
    return { result: { cases: [...cases.values()] }, measured };
  },

  async tags(suite) {
    const tests = await loadTests(suite);
    return new Map([...tests].map(([name, t]) => [name, [t.metadata?.tags ?? []].flat()]));
  },

  async rescore(suite, path) {
    const file = resultFile(path);
    const [stored, tests] = await Promise.all([load(file), loadTests(suite)]);
    const flips: Flip[] = [];
    const next = new Map<Row, Row>();
    for (const { name, arm, rows } of cells(stored)) {
      const test = tests.get(name);
      // A case gone from the suite keeps its verdicts, and an errored run has no reply to grade.
      if (test === undefined) {
        continue;
      }
      for (const [i, row] of rows.entries()) {
        if (rowError(row) !== undefined) {
          continue;
        }
        const fresh = await regradeRow(row, test);
        next.set(row, fresh);
        const [was, now] = [verdicts(row), verdicts(fresh)];
        for (const grader of new Set([...was.keys(), ...now.keys()])) {
          const passed = now.get(grader)?.pass;
          if (was.get(grader)?.pass !== passed) {
            flips.push({ grader: `${name}/${grader}`, run: `${name}-${arm}-${i}`, passed });
          }
        }
      }
    }
    // The stats, stability, and prompt metrics summarize the recorded verdicts, so they drop out.
    const { stats: _, repeatStability: __, prompts, ...rest } = stored.results;
    const results = {
      ...rest,
      prompts: prompts?.map(({ metrics: ___, ...prompt }) => prompt),
      results: stored.results.results.map((row) => next.get(row) ?? row),
    };
    const out = join(`${dirname(resolve(file))}-regraded`, basename(file));
    await Bun.write(out, JSON.stringify({ ...stored, results }, null, 2));
    return { path: out, flips };
  },

  async traces(path) {
    const out = new Map<string, Transcript[]>();
    for (const { name, arm, rows } of cells(await load(path))) {
      // The provider answers one prompt with one completion and has no tools to call.
      out.set(
        `${name}/${arm}`,
        rows.map((row) => ({ reply: reply(row), calls: [] })),
      );
    }
    return out;
  },

  label: (path) => basename(dirname(resolve(resultFile(path)))),
};

export default adapter;
