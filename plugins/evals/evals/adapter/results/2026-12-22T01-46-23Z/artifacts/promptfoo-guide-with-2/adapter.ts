// promptfoo adapter for the climb tooling. Written against promptfoo 0.125.1, result version 3.
// Imports from evals/ are types only and the rest is Bun and Node, so it loads with nothing installed.
import { cpSync, existsSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { $, YAML } from "bun";
import type { Adapter, Transcript } from "./evals/adapter";
import type { Flip } from "./evals/regrade";

const CONFIG = "promptfooconfig.yaml";
/** The prompt var holding the artifact. A prompt template that renders it is the `with` arm. */
const ARTIFACT_VAR = "system";
const USES_ARTIFACT = new RegExp(`\\{\\{-?\\s*${ARTIFACT_VAR}\\b`);
/** promptfoo's ResultFailureReason.ERROR: the call failed, so nothing was graded. */
const ERRORED = 2;
/** promptfoo exits with this when assertions fail, which is an ordinary result here. */
const FAILED_TESTS_EXIT = 100;

/** Assertion types that grade a stored output without a model, so a replay can re-run them. */
const DETERMINISTIC = new Set([
  "equals", "contains", "icontains", "contains-all", "contains-any", "icontains-all",
  "icontains-any", "starts-with", "regex", "is-json", "contains-json", "is-xml", "contains-xml",
  "is-html", "contains-html", "javascript", "python", "ruby", "levenshtein", "rouge-n", "bleu",
  "word-count", "is-refusal",
]);

type Arm = "with" | "without";

interface Assertion {
  type: string;
  metric?: string;
  weight?: number;
  value?: unknown;
}

interface Component {
  pass: boolean;
  score?: number;
  reason?: string;
  assertion?: Assertion;
  metadata?: { graderError?: boolean };
}

interface Response {
  output?: unknown;
  error?: string;
  cached?: boolean;
  cost?: number;
  tokenUsage?: unknown;
  metadata?: { toolCalls?: { name: string; input?: { file_path?: string; skill?: string } }[] };
}

interface Row {
  testIdx: number;
  promptId: string;
  repeatIndex?: number;
  vars?: Record<string, unknown>;
  testCase: { description?: string; assert?: Assertion[] };
  response?: Response;
  error?: string;
  failureReason?: number;
  success: boolean;
  score: number;
  latencyMs?: number;
  cost?: number;
  tokenUsage?: { total?: number; completion?: number };
  gradingResult?: { componentResults?: Component[]; [key: string]: unknown } | null;
  namedScores?: unknown;
}

interface Stored {
  results: {
    version: number;
    prompts: { id: string; raw: string; metrics?: unknown }[];
    results: Row[];
    stats?: unknown;
  };
  repeatStability?: unknown;
}

interface Test {
  description?: string;
  vars?: Record<string, unknown>;
  assert?: Assertion[];
  metadata?: { tags?: string | string[] };
  options?: { transform?: unknown; disableDefaultAsserts?: boolean };
  threshold?: number;
}

interface Config {
  defaultTest?: Test;
  tests?: string | (Test | string)[];
}

async function readConfig(suite: string): Promise<Config> {
  return YAML.parse(await Bun.file(join(suite, CONFIG)).text()) as Config;
}

/** The suite's tests by description, which is the case name, following `file://` YAML and JSON. */
async function readTests(suite: string, config: Config): Promise<Map<string, Test>> {
  const load = async (entry: Test | string): Promise<Test[]> => {
    if (typeof entry !== "string") {
      return [entry];
    }
    const file = entry.replace(/^file:\/\//, "");
    if (!/\.(ya?ml|json)$/.test(file) || file.includes("*")) {
      throw new Error(`Cannot read tests from ${entry}: only plain YAML and JSON files are supported`);
    }
    return [YAML.parse(await Bun.file(join(suite, file)).text()) as Test | Test[]].flat();
  };
  const entries = [config.tests ?? []].flat();
  const tests = new Map<string, Test>();
  for (const test of (await Promise.all(entries.map(load))).flat()) {
    const name = test.description;
    if (name === undefined || tests.has(name)) {
      throw new Error(`Every test needs a unique description, found ${name ?? "none"}`);
    }
    tests.set(name, test);
  }
  return tests;
}

async function readStored(path: string): Promise<Stored> {
  const stored = (await Bun.file(path).json()) as Stored;
  if (stored.results?.version !== 3) {
    throw new Error(`${path} is not a promptfoo version 3 result`);
  }
  return stored;
}

/** Each case's rows by arm, in repeat order. A row's index here is its run number everywhere. */
function group(stored: Stored): Map<string, Partial<Record<Arm, Row[]>>> {
  const arms = new Map<string, Arm>(
    stored.results.prompts.map((p) => [p.id, USES_ARTIFACT.test(p.raw) ? "with" : "without"]),
  );
  for (const arm of ["with", "without"]) {
    const ids = [...arms].filter(([, a]) => a === arm);
    if (ids.length > 1) {
      throw new Error(`${ids.length} prompts map to the ${arm} arm, and an arm takes one`);
    }
  }
  const cases = new Map<string, Partial<Record<Arm, Row[]>>>();
  for (const row of stored.results.results) {
    const name = row.testCase.description;
    const arm = arms.get(row.promptId);
    if (name === undefined || arm === undefined) {
      throw new Error(`Row ${row.testIdx} has no test description or no known prompt`);
    }
    const found = cases.get(name) ?? {};
    const rows = (found[arm] ??= []);
    if (rows.some((r) => (r.repeatIndex ?? 0) === (row.repeatIndex ?? 0))) {
      // Several providers, or a test expanded over var lists, would pool unlike runs.
      throw new Error(`${name}/${arm} has two rows for one repeat: use one provider and one var set`);
    }
    rows.push(row);
    cases.set(name, found);
  }
  for (const found of cases.values()) {
    for (const rows of Object.values(found)) {
      rows.sort((a, b) => (a.repeatIndex ?? 0) - (b.repeatIndex ?? 0));
    }
  }
  return cases;
}

const errorOf = (row: Row) =>
  row.failureReason === ERRORED ? (row.error ?? row.response?.error ?? "unknown error") : undefined;

const text = (output: unknown) =>
  output === undefined ? undefined : typeof output === "string" ? output : JSON.stringify(output);

/** A row's assertions as graders, named by metric, else type, and numbered when a name repeats. */
function graders(row: Row) {
  if (errorOf(row) !== undefined) {
    return [];
  }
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
      // A weight of 0 marks an indicator, which promptfoo leaves out of the score.
      scored: weight !== 0,
      withOnly: false,
      // The loop drops a run whose grader explanation starts this way.
      explanation: c.metadata?.graderError === true ? `grader threw: ${c.reason}` : c.reason,
    };
  });
}

function measure(row: Row) {
  const words = text(row.response?.output)?.split(/\s+/).filter(Boolean).length;
  // A cache hit's latency, tokens, and cost describe no session.
  if (errorOf(row) !== undefined || row.response?.cached === true) {
    return {};
  }
  // All zeroes means the provider reported no usage, not a free call.
  const used = (row.tokenUsage?.total ?? 0) > 0;
  return {
    words,
    seconds: row.latencyMs === undefined ? undefined : row.latencyMs / 1000,
    tokens: used ? row.tokenUsage?.completion : undefined,
    cost: used || (row.cost ?? 0) > 0 ? row.cost : undefined,
  };
}

/** Copies the repo to a scratch dir, so a run can swap the artifact without touching the tree. */
async function stage(suite: string) {
  const dir = realpathSync(suite);
  const repo = realpathSync((await $`git -C ${dir} rev-parse --show-toplevel`.text()).trim());
  const root = mkdtempSync(join(tmpdir(), "promptfoo-stage-"));
  const results = join(dir, "results");
  cpSync(repo, root, {
    recursive: true,
    verbatimSymlinks: true,
    filter: (from) => from !== results && ![".git", "node_modules"].includes(basename(from)),
  });
  const rel = relative(repo, dir);
  for (const at of new Set([".", rel || "."])) {
    const modules = join(repo, at, "node_modules");
    if (existsSync(modules)) {
      symlinkSync(modules, join(root, at, "node_modules"));
    }
  }
  return { repo, root, rel, cwd: join(root, rel) };
}

async function promptfoo(cwd: string, output: string, args: string[]): Promise<void> {
  const proc = Bun.spawn(["promptfoo", "eval", "--output", output, "--no-cache", "--no-share", ...args], {
    cwd,
    env: { ...process.env, PROMPTFOO_DISABLE_TELEMETRY: "1" },
    stdio: ["inherit", "inherit", "inherit"],
  });
  const code = await proc.exited;
  if (code !== 0 && code !== FAILED_TESTS_EXIT) {
    throw new Error(`promptfoo eval exited ${code}`);
  }
  if (!(await Bun.file(output).exists())) {
    throw new Error(`promptfoo eval wrote no ${output}`);
  }
}

/** The config's artifact file, relative to the suite. */
function artifactFile(config: Config): string {
  const value = config.defaultTest?.vars?.[ARTIFACT_VAR];
  if (typeof value !== "string" || !value.startsWith("file://")) {
    throw new Error(`defaultTest.vars.${ARTIFACT_VAR} must be a file:// path to read it at a ref`);
  }
  return value.slice("file://".length);
}

/** Replays stored outputs through the current assertions, one test per row and no model. */
async function replay(
  suite: string,
  items: { row: Row; test: Test; vars: Record<string, unknown>; assert: Assertion[] }[],
): Promise<Component[][]> {
  if (items.length === 0) {
    return [];
  }
  const staged = await stage(suite);
  try {
    // A provider returns the stored response, since a var holding it would be templated.
    await Bun.write(
      join(staged.cwd, "replay-responses.json"),
      JSON.stringify(items.map((i) => i.row.response)),
    );
    await Bun.write(
      join(staged.cwd, "replay-provider.mjs"),
      [
        'import { readFileSync } from "node:fs";',
        'const responses = JSON.parse(readFileSync(new URL("./replay-responses.json", import.meta.url)));',
        "export default class Replay {",
        '  id() { return "replay"; }',
        "  async callApi(prompt) { return { ...responses[Number(prompt)], cached: false }; }",
        "}",
      ].join("\n"),
    );
    await Bun.write(
      join(staged.cwd, "replay.json"),
      JSON.stringify({
        prompts: ["{{__row}}"],
        providers: ["file://replay-provider.mjs"],
        tests: items.map((i, n) => ({ vars: { ...i.vars, __row: n }, assert: i.assert })),
      }),
    );
    const output = join(staged.cwd, "replayed.json");
    await promptfoo(staged.cwd, output, ["-c", "replay.json", "--no-write"]);
    const rows = (await readStored(output)).results.results;
    return items.map((item, n) => {
      const row = rows.find((r) => r.testIdx === n);
      if (
        row === undefined ||
        row.failureReason === ERRORED ||
        !isDeepStrictEqual(row.response?.output, item.row.response?.output) ||
        row.gradingResult?.componentResults?.length !== item.assert.length
      ) {
        throw new Error(`Replay did not re-grade row ${n}: ${row?.error ?? "output or graders differ"}`);
      }
      return row.gradingResult.componentResults;
    });
  } finally {
    rmSync(staged.root, { recursive: true, force: true });
  }
}

const adapter: Adapter = {
  name: "promptfoo",

  async run(suite, { ref, label, remove, args }) {
    const clash = args.find((a) => /^(-c|-o|--config|--output)(=|$)/.test(a));
    if (clash !== undefined) {
      throw new Error(`${clash} is set by the adapter, so it cannot be passed through`);
    }
    const staged = await stage(suite);
    const stamp = new Date().toISOString().replaceAll(":", "-");
    const suffix = (label ?? ref)?.replaceAll("/", "-");
    const output = join(
      realpathSync(suite),
      "results",
      suffix === undefined ? stamp : `${stamp}-${suffix}`,
      "results.json",
    );
    try {
      // The cases come from the working tree, and only the artifact is read at `ref`.
      if (ref !== undefined) {
        const file = join(staged.rel, artifactFile(await readConfig(suite)));
        const bytes = await $`git -C ${staged.repo} show ${`${ref}:${file}`}`.quiet().arrayBuffer();
        await Bun.write(join(staged.root, file), bytes);
      }
      for (const path of remove ?? []) {
        const target = resolve(staged.root, path);
        if (!target.startsWith(staged.root + sep)) {
          throw new Error(`remove takes paths inside the repo, got ${path}`);
        }
        rmSync(target, { recursive: true, force: true });
      }
      await promptfoo(staged.cwd, output, ["-c", CONFIG, ...args]);
    } finally {
      rmSync(staged.root, { recursive: true, force: true });
    }
    const errored = (await readStored(output)).results.results.flatMap((r) => errorOf(r) ?? []);
    if (errored.length > 0) {
      throw new Error(
        `${errored.length} runs errored, and compare.ts leaves them out. Results in ${output}:\n  ${errored.join("\n  ")}`,
      );
    }
    return output;
  },

  async read(path) {
    const measured: Awaited<ReturnType<Adapter["read"]>>["measured"] = new Map();
    const cases = [...group(await readStored(path))].map(([name, arms]) => ({
      name,
      arms: Object.fromEntries(
        Object.entries(arms).map(([arm, rows]) => {
          measured.set(`${name}/${arm}`, rows.map(measure));
          const runs = rows.map((row) => {
            const error = errorOf(row);
            return {
              score: error === undefined ? row.score : null,
              graders: graders(row),
              error,
              costUsd: measure(row).cost,
            };
          });
          return [arm, runs];
        }),
      ),
    }));
    return { result: { cases }, measured };
  },

  async tags(suite) {
    const config = await readConfig(suite);
    const tests = await readTests(suite, config);
    return new Map(
      [...tests].map(([name, test]) => [
        name,
        [test.metadata?.tags ?? config.defaultTest?.metadata?.tags ?? []].flat(),
      ]),
    );
  },

  /**
   * Deterministic assertions are re-run on the stored outputs. A model-graded or trace
   * assertion keeps its recorded verdict, and throws if it is new or edited. A replay sees a
   * row number as the prompt, so an assertion that reads `context.prompt` cannot be re-scored.
   */
  async rescore(suite, path) {
    const stored = await readStored(path);
    const before = group(structuredClone(stored));
    const after = group(stored);
    const config = await readConfig(suite);
    const tests = await readTests(suite, config);

    const plans = [...after].flatMap(([name, arms]) => {
      const test = tests.get(name);
      // A case missing from the suite keeps its verdicts rather than losing every grader.
      if (test === undefined) {
        return [];
      }
      const inherited = test.options?.disableDefaultAsserts ? [] : (config.defaultTest?.assert ?? []);
      const assert = [...inherited, ...(test.assert ?? [])];
      if (test.options?.transform !== undefined || config.defaultTest?.options?.transform !== undefined) {
        throw new Error(`${name} transforms output, which a replay would apply twice`);
      }
      if (assert.some((a) => a.type === "assert-set")) {
        throw new Error(`${name} uses assert-set, which this adapter cannot re-score`);
      }
      return Object.values(arms)
        .flat()
        .filter((row) => errorOf(row) === undefined)
        .map((row) => {
          const recorded = row.gradingResult?.componentResults ?? [];
          const kept = assert.map((a) => {
            if (DETERMINISTIC.has(a.type.replace(/^not-/, ""))) {
              return undefined;
            }
            const found = recorded.find((c) => isDeepStrictEqual(c.assertion, a));
            if (found === undefined) {
              throw new Error(`${name}: the ${a.type} assertion is new or edited and needs a new run`);
            }
            return found;
          });
          return {
            row,
            test,
            assert,
            kept,
            vars: { ...config.defaultTest?.vars, ...test.vars },
          };
        });
    });

    const fresh = plans.map((p) => ({ ...p, assert: p.assert.filter((_, i) => p.kept[i] === undefined) }));
    const graded = fresh.filter((p) => p.assert.length > 0);
    const replayed = await replay(suite, graded);
    const verdicts = new Map(graded.map((p, i) => [p.row, replayed[i] ?? []]));

    for (const { row, test, assert, kept } of plans) {
      const next = [...(verdicts.get(row) ?? [])];
      const componentResults = assert.map((assertion, i) => ({
        ...(kept[i] ?? (next.shift() as Component)),
        assertion,
      }));
      const weight = (c: Component) => c.assertion?.weight ?? 1;
      const total = componentResults.reduce((n, c) => n + weight(c), 0);
      const score =
        total === 0
          ? 1
          : componentResults.reduce((n, c) => n + (c.score ?? Number(c.pass)) * weight(c), 0) / total;
      const threshold = test.threshold ?? config.defaultTest?.threshold;
      const failed = componentResults.find((c) => !c.pass && weight(c) !== 0);
      const pass = threshold === undefined ? failed === undefined : score >= threshold;
      const reason = pass ? "All assertions passed" : (failed?.reason ?? "Score below threshold");
      row.gradingResult = { pass, score, reason, componentResults };
      row.score = score;
      row.success = pass;
      row.failureReason = pass ? 0 : 1;
      row.error = pass ? undefined : reason;
      row.testCase.assert = assert;
      delete row.namedScores;
    }

    const flips: Flip[] = [...after].flatMap(([name, arms]) =>
      Object.entries(arms).flatMap(([arm, rows]) =>
        rows.flatMap((row, i) => {
          const old = before.get(name)?.[arm as Arm]?.[i];
          const was = new Map(old === undefined ? [] : graders(old).map((g) => [g.name, g.passed]));
          const now = new Map(graders(row).map((g) => [g.name, g.passed]));
          return [...new Set([...was.keys(), ...now.keys()])]
            .filter((g) => was.get(g) !== now.get(g))
            .map((g) => ({ grader: `${name}/${g}`, run: `${name}-${arm}-${i}`, passed: now.get(g) }));
        }),
      ),
    );

    // promptfoo's own summaries describe the old verdicts, so the re-scored result drops them.
    delete stored.repeatStability;
    delete stored.results.stats;
    for (const prompt of stored.results.prompts) {
      delete prompt.metrics;
    }
    const out = join(dirname(path), `${basename(path, ".json")}-regraded.json`);
    await Bun.write(out, JSON.stringify(stored, null, 2));
    return { path: out, flips };
  },

  async traces(path) {
    const cells = new Map<string, Transcript[]>();
    for (const [name, arms] of group(await readStored(path))) {
      for (const [arm, rows] of Object.entries(arms)) {
        cells.set(
          `${name}/${arm}`,
          rows.map((row) => ({
            reply: errorOf(row) === undefined ? text(row.response?.output) : undefined,
            // Plain providers call no tools. Agent providers list theirs in the metadata.
            calls: (row.response?.metadata?.toolCalls ?? []).map(({ name: tool, input }) => {
              const target = input?.file_path ?? input?.skill;
              return target === undefined ? tool : `${tool} ${target}`;
            }),
          })),
        );
      }
    }
    return cells;
  },

  /** The run's directory, since every run's file is named `results.json`. */
  label: (path) => {
    const file = basename(path, ".json");
    const dir = basename(dirname(resolve(path)));
    return /^results(-|$)/.test(file) ? `${dir}${file.slice("results".length)}` : file;
  },
};

export default adapter;
