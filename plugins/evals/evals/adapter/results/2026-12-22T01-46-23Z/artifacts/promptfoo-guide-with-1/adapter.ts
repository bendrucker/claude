// Climb adapter for this project's promptfoo suite: `prompt.txt` is the artifact, and
// `promptfooconfig.yaml` runs each test under a prompt with it and a prompt without it.
// Imports from `evals/` are types only, so this module needs nothing but Bun and `promptfoo`.
import { existsSync } from "node:fs";
import { cp, lstat, mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { $ } from "bun";
import type { Adapter, Transcript } from "./evals/adapter";

const CONFIG = "promptfooconfig.yaml";
const ARTIFACT = "prompt.txt";
/** The prompt template variable that carries the artifact, which only the "with" prompt uses. */
const ARTIFACT_VAR = "system";
/** promptfoo's exit code when the eval finished and some test failed. */
const TESTS_FAILED = 100;
/** `failureReason` of a row whose provider or grader errored. 1 is an ordinary failed assertion. */
const ERRORED = 2;
/** Assertion types that can be re-graded from the stored output alone, without any model call. */
const OFFLINE = new Set([
  "equals",
  "contains",
  "icontains",
  "contains-any",
  "icontains-any",
  "contains-all",
  "icontains-all",
  "starts-with",
  "regex",
  "is-json",
  "contains-json",
  "javascript",
  "python",
  "levenshtein",
  "rouge-n",
  "word-count",
]);

interface Assertion {
  type: string;
  value?: unknown;
  metric?: string;
  weight?: number;
  transform?: unknown;
}

interface Test {
  description?: string;
  vars?: Record<string, unknown>;
  metadata?: { tags?: string | string[] };
  options?: Record<string, unknown>;
  assert?: Assertion[];
  threshold?: number;
}

interface Config {
  defaultTest?: Test;
  tests: Test[];
}

interface Component {
  pass: boolean;
  score: number;
  reason?: string;
  assertion?: Assertion | null;
}

interface Row {
  promptIdx: number;
  repeatIndex?: number;
  testCase: Test;
  response?: { output?: unknown; cached?: boolean } | null;
  error?: string | null;
  failureReason?: number;
  success: boolean;
  score: number;
  latencyMs?: number;
  cost?: number;
  tokenUsage?: { total?: number; completion?: number };
  gradingResult?: { pass: boolean; score: number; componentResults?: Component[] } | null;
}

interface Stored {
  results: {
    prompts: { raw: string; metrics?: unknown }[];
    results: Row[];
    stats?: unknown;
    repeatStability?: unknown;
  };
}

const load = async (path: string): Promise<Stored> => Bun.file(path).json();

/** The suite's directory, given as itself or as its config file. */
const suiteDir = (suite: string) => resolve(basename(suite) === CONFIG ? dirname(suite) : suite);

async function readConfig(suite: string): Promise<Config> {
  const path = join(suiteDir(suite), CONFIG);
  const config = Bun.YAML.parse(await Bun.file(path).text()) as Config;
  if (!Array.isArray(config.tests) || config.tests.some((t) => typeof t !== "object")) {
    throw new Error(`${path}: the adapter reads only tests written inline`);
  }
  const names = config.tests.map((t) => t.description);
  if (names.some((n) => !n) || new Set(names).size !== names.length) {
    throw new Error(`${path}: every test needs its own description, which names its case`);
  }
  return config;
}

function caseName(row: Row): string {
  const name = row.testCase.description;
  if (!name) {
    throw new Error("A stored row has no test description to name its case");
  }
  return name;
}

const graderName = (a: Assertion) => a.metric ?? `${a.type} ${JSON.stringify(a.value)}`;

/** A row's assertion verdicts, each under a name unique within the run. */
function components(row: Row): (Component & { name: string; assertion: Assertion })[] {
  const seen = new Map<string, number>();
  return (row.gradingResult?.componentResults ?? []).map((c) => {
    if (c.assertion == null) {
      throw new Error(`${caseName(row)}: a verdict with no assertion, such as an assert-set`);
    }
    const base = graderName(c.assertion);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { ...c, assertion: c.assertion, name: n === 1 ? base : `${base} #${n}` };
  });
}

/**
 * Rows by `<case>/<arm>`, in repeat order, so a row's position is its run index everywhere.
 * `testIdx` is no key: promptfoo numbers each repeat of a test separately.
 */
function cells(stored: Stored): Map<string, { name: string; arm: string; rows: Row[] }> {
  const artifact = new RegExp(`\\{\\{\\s*${ARTIFACT_VAR}\\b`);
  const out = new Map<string, { name: string; arm: string; rows: Row[] }>();
  const taken = new Set<string>();
  const sorted = stored.results.results.toSorted(
    (a, b) => (a.repeatIndex ?? 0) - (b.repeatIndex ?? 0),
  );
  for (const row of sorted) {
    const prompt = stored.results.prompts[row.promptIdx];
    if (prompt === undefined) {
      throw new Error(`No prompt ${row.promptIdx} in the stored result`);
    }
    const name = caseName(row);
    const arm = artifact.test(prompt.raw) ? "with" : "without";
    const key = `${name}/${arm}`;
    const id = `${key}/${row.repeatIndex ?? 0}`;
    // A second provider or prompt per arm would otherwise pool into one cell.
    if (taken.has(id)) {
      throw new Error(`Two rows for ${id}: the adapter expects one provider and one prompt per arm`);
    }
    taken.add(id);
    const cell = out.get(key) ?? { name, arm, rows: [] };
    cell.rows.push(row);
    out.set(key, cell);
  }
  return out;
}

const outputText = (row: Row): string | undefined => {
  const output = row.response?.output;
  return output === undefined || typeof output === "string" ? output : JSON.stringify(output);
};

/** A copy of the suite's files, leaving out run output and anything that is not a plain file. */
async function stage(root: string): Promise<string> {
  const target = await mkdtemp(join(tmpdir(), "promptfoo-suite-"));
  const skipped = new Set([".git", ".claude", "node_modules", "results", "runs"].map((d) => join(root, d)));
  await cp(root, target, {
    recursive: true,
    filter: async (source) => {
      const stat = await lstat(source);
      return !skipped.has(source) && (stat.isFile() || stat.isDirectory());
    },
  });
  if (existsSync(join(root, "node_modules"))) {
    await symlink(join(root, "node_modules"), join(target, "node_modules"));
  }
  return target;
}

async function evaluate(cwd: string, config: string, output: string, args: string[]) {
  const proc = Bun.spawn(
    ["promptfoo", "eval", "-c", config, "--output", output, "--no-cache", ...args],
    { cwd, env: process.env, stdio: ["inherit", "inherit", "inherit"] },
  );
  const code = await proc.exited;
  if (code !== 0 && code !== TESTS_FAILED) {
    throw new Error(`promptfoo eval exited ${code}`);
  }
  if (!(await Bun.file(output).exists())) {
    throw new Error(`promptfoo eval wrote no result at ${output}`);
  }
}

/**
 * The assertions a case is graded on now, with the test that carries them. Returns undefined for
 * a case no longer in the suite, whose rows keep their verdicts.
 */
function current(config: Config, name: string) {
  const test = config.tests.find((t) => t.description === name);
  if (test === undefined) {
    return undefined;
  }
  const assert = [...(config.defaultTest?.assert ?? []), ...(test.assert ?? [])];
  const options = { ...config.defaultTest?.options, ...test.options };
  if (options.transform !== undefined || assert.some((a) => a.transform !== undefined)) {
    throw new Error(`${name}: stored outputs can't be re-graded through a transform`);
  }
  if (assert.some((a) => a.type === "assert-set")) {
    throw new Error(`${name}: the adapter can't re-grade an assert-set`);
  }
  return {
    assert,
    vars: { ...config.defaultTest?.vars, ...test.vars },
    threshold: test.threshold ?? config.defaultTest?.threshold,
  };
}

const offline = (a: Assertion) => OFFLINE.has(a.type.replace(/^not-/, ""));

const adapter: Adapter = {
  name: "promptfoo",

  async run(suite, { ref, label, remove, args }) {
    if (remove !== undefined && remove.length > 0) {
      throw new Error("The promptfoo adapter can't delete paths: the suite has no staged plugins");
    }
    const root = suiteDir(suite);
    const staged = await stage(root);
    try {
      if (ref !== undefined) {
        const text = await $`git -C ${root} show ${`${ref}:./${ARTIFACT}`}`.quiet().arrayBuffer();
        await Bun.write(join(staged, ARTIFACT), text);
      }
      const stamp = new Date().toISOString().replaceAll(":", "-").replace(".", "-");
      const suffix = label ?? ref?.replaceAll("/", "-");
      const output = join(
        root,
        "results",
        suffix === undefined ? stamp : `${stamp}-${suffix}`,
        "results.json",
      );
      await mkdir(dirname(output), { recursive: true });
      await evaluate(staged, CONFIG, output, args);
      return output;
    } finally {
      await rm(staged, { recursive: true, force: true });
    }
  },

  async read(path) {
    const cases = new Map<string, Record<string, object[]>>();
    const measured = new Map<string, Record<string, number | undefined>[]>();
    for (const [key, { name, arm, rows }] of cells(await load(path))) {
      const arms = cases.get(name) ?? {};
      arms[arm] = rows.map((row) => {
        if (row.failureReason === ERRORED) {
          return { score: null, graders: [], error: row.error ?? "promptfoo error" };
        }
        return {
          score: row.score,
          costUsd: row.cost,
          graders: components(row).map((c) => ({
            name: c.name,
            passed: c.pass,
            weight: c.assertion.weight ?? 1,
            scored: c.assertion.weight !== 0,
            explanation: c.reason,
          })),
        };
      });
      cases.set(name, arms);
      measured.set(
        key,
        rows.map((row) => {
          if (row.failureReason === ERRORED) {
            return {};
          }
          // A cached response's latency and usage describe the cache, not a model call.
          const fresh = row.response?.cached !== true;
          // Zero total tokens means the provider reported no usage.
          const counted = fresh && (row.tokenUsage?.total ?? 0) > 0;
          return {
            words: outputText(row)?.split(/\s+/).filter(Boolean).length,
            seconds: fresh && row.latencyMs !== undefined ? row.latencyMs / 1000 : undefined,
            tokens: counted ? row.tokenUsage?.completion : undefined,
            cost: fresh ? row.cost : undefined,
          };
        }),
      );
    }
    return {
      result: { cases: [...cases].map(([name, arms]) => ({ name, arms: arms as never })) },
      measured,
    };
  },

  async tags(suite) {
    const config = await readConfig(suite);
    const list = (t?: Test) => [t?.metadata?.tags ?? []].flat();
    return new Map(
      config.tests.map((t) => [
        t.description as string,
        [...new Set([...list(config.defaultTest), ...list(t)])],
      ]),
    );
  },

  // Replays stored outputs through promptfoo's `echo` provider, so promptfoo's own assertion
  // engine does the grading. Model-graded and latency or cost assertions keep their verdicts.
  async rescore(suite, path) {
    const config = await readConfig(suite);
    const stored = await load(path);
    const replays: { id: string; name: string; row: Row; output: string; now: NonNullable<ReturnType<typeof current>> }[] = [];
    for (const { name, arm, rows } of cells(stored).values()) {
      const now = current(config, name);
      for (const [n, row] of rows.entries()) {
        if (now === undefined || row.failureReason === ERRORED) {
          continue;
        }
        const output = row.response?.output;
        if (typeof output !== "string") {
          throw new Error(`${name}/${arm}/${n}: only a text output can be replayed`);
        }
        replays.push({ id: `${name}-${arm}-${n}`, name, row, output, now });
      }
    }

    const graded = new Map<number, Row>();
    const tests = replays.flatMap(({ output, now }, i) => {
      const assert = now.assert.filter(offline);
      return assert.length === 0
        ? []
        : [{ vars: { ...now.vars, replay_output: output }, metadata: { replayRow: i }, assert }];
    });
    if (tests.length > 0) {
      const staged = await stage(suiteDir(suite));
      try {
        const replay = { prompts: ["{{replay_output}}"], providers: ["echo"], tests };
        await Bun.write(join(staged, "replay.json"), JSON.stringify(replay));
        const output = join(staged, "replayed.json");
        await evaluate(staged, "replay.json", output, ["--no-write", "--no-share"]);
        for (const row of (await load(output)).results.results) {
          const i = (row.testCase as { metadata: { replayRow: number } }).metadata.replayRow;
          graded.set(i, row);
        }
      } finally {
        await rm(staged, { recursive: true, force: true });
      }
    }

    const flips: Awaited<ReturnType<Adapter["rescore"]>>["flips"] = [];
    for (const [i, { id, name, row, output, now }] of replays.entries()) {
      const replayed = graded.get(i);
      if (now.assert.some(offline)) {
        if (replayed === undefined || replayed.failureReason === ERRORED) {
          throw new Error(`${id}: the replay did not grade this run: ${replayed?.error ?? "no row"}`);
        }
        // Templating in the replay could rewrite an output that holds `{{`.
        if (replayed.response?.output !== output) {
          throw new Error(`${id}: the replay changed the output it was meant to grade`);
        }
      }
      const before = components(row);
      const recorded = new Map(before.map((c) => [c.name, c]));
      const fresh = new Map((replayed ? components(replayed) : []).map((c) => [c.name, c]));
      // Name the current assertions the way `components` names verdicts.
      const names = components({
        ...row,
        gradingResult: {
          pass: true,
          score: 1,
          componentResults: now.assert.map((assertion) => ({ pass: true, score: 1, assertion })),
        },
      });
      const next = names.flatMap(({ name: grader, assertion }) => {
        const verdict = offline(assertion) ? fresh.get(grader) : recorded.get(grader);
        // A new assertion that needs a model has no verdict to give.
        return verdict === undefined ? [] : [{ ...verdict, assertion, name: grader }];
      });
      const after = new Map(next.map((c) => [c.name, c.pass]));
      for (const grader of new Set([...recorded.keys(), ...after.keys()])) {
        if (recorded.get(grader)?.pass !== after.get(grader)) {
          flips.push({ grader: `${name}/${grader}`, run: id, passed: after.get(grader) });
        }
      }
      const total = next.reduce((sum, c) => sum + (c.assertion.weight ?? 1), 0);
      // With nothing left to score, the run keeps its recorded score.
      const score =
        total === 0
          ? row.score
          : next.reduce((sum, c) => sum + c.score * (c.assertion.weight ?? 1), 0) / total;
      const pass =
        now.threshold === undefined
          ? next.every((c) => c.pass || c.assertion.weight === 0)
          : score >= now.threshold;
      const failed = next.find((c) => !c.pass);
      Object.assign(row, {
        score,
        success: pass,
        failureReason: pass ? 0 : 1,
        error: pass ? null : (failed?.reason ?? null),
        gradingResult: {
          ...row.gradingResult,
          pass,
          score,
          componentResults: next.map(({ name: _, ...c }) => c),
        },
      });
    }

    // promptfoo's summaries describe the old verdicts.
    delete stored.results.stats;
    delete stored.results.repeatStability;
    for (const prompt of stored.results.prompts) {
      delete prompt.metrics;
    }
    const out = join(`${dirname(resolve(path))}-regraded`, basename(path));
    await Bun.write(out, JSON.stringify(stored, null, 2));
    return { path: out, flips };
  },

  // A promptfoo case here is one completion: a reply and no tool calls.
  async traces(path) {
    return new Map<string, Transcript[]>(
      [...cells(await load(path))].map(([key, { rows }]) => [
        key,
        rows.map((row) => ({ reply: outputText(row), calls: [] })),
      ]),
    );
  },

  label: (path) => basename(dirname(path)),
};

export default adapter;
