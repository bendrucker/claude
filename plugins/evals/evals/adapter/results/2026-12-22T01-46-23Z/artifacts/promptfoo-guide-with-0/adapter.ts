/**
 * promptfoo adapter for the climb tooling. A case is a test's `description`, the arms are the two
 * prompt labels, and the artifact is the file `defaultTest.vars.system` points to.
 */
import { cp, lstat, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { $, YAML } from "bun";
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";

const CONFIG = "promptfooconfig.yaml";
const ARMS: Record<string, "with" | "without"> = {
  "with-system-prompt": "with",
  "no-system-prompt": "without",
};
/** promptfoo's `failureReason` for a provider or grader error. A failed assertion also sets `error`. */
const ERRORED = 2;
/** `promptfoo eval` exits 100 when a test fails, which is a normal result here. */
const EXIT_OK = [0, 100];

interface Assertion {
  type: string;
  metric?: string;
  weight?: number;
}
interface Test {
  description?: string;
  vars?: Record<string, unknown>;
  assert?: Assertion[];
  metadata?: { tags?: string[] };
  options?: Record<string, unknown>;
}
interface Config {
  defaultTest?: Test;
  tests: Test[];
}
interface Grading {
  pass: boolean;
  score: number;
  reason?: string;
  namedScores?: Record<string, number>;
  componentResults?: { pass: boolean; reason?: string; assertion?: Assertion }[];
}
interface Row {
  testCase: Test;
  prompt: { label: string };
  repeatIndex?: number;
  testIdx: number;
  response?: {
    output?: unknown;
    tokenUsage?: { completion?: number };
    cached?: boolean;
  };
  gradingResult?: Grading | null;
  success: boolean;
  score: number;
  failureReason?: number;
  error?: string | null;
  namedScores?: Record<string, number>;
  latencyMs?: number;
  cost?: number;
}
interface Stored {
  results: { results: Row[]; stats?: unknown; prompts?: { metrics?: unknown }[] };
  repeatStability?: unknown;
}

const load = (path: string): Promise<Stored> => Bun.file(path).json();

const suiteDir = (suite: string) =>
  resolve(/\.ya?ml$/.test(suite) ? dirname(suite) : suite);

async function config(dir: string): Promise<Config> {
  const parsed = YAML.parse(await Bun.file(join(dir, CONFIG)).text()) as Config;
  if (!Array.isArray(parsed.tests) || parsed.tests.some((t) => !t?.description)) {
    throw new Error(`${CONFIG}: this adapter needs inline tests, each with a description`);
  }
  const names = parsed.tests.map((t) => t.description);
  if (new Set(names).size !== names.length) {
    throw new Error(`${CONFIG}: test descriptions name the cases, so they must be unique`);
  }
  return parsed;
}

/** Each `<case>/<arm>`'s rows in run order, shared by `read`, `traces`, and `rescore`. */
function cells(rows: Row[]) {
  const out = new Map<string, { name: string; arm: "with" | "without"; rows: Row[] }>();
  const ordered = rows.toSorted(
    (a, b) => (a.repeatIndex ?? 0) - (b.repeatIndex ?? 0) || a.testIdx - b.testIdx,
  );
  for (const row of ordered) {
    const name = row.testCase.description;
    const arm = ARMS[row.prompt.label];
    if (name === undefined || arm === undefined) {
      throw new Error(`row has no case description or an unknown prompt label: ${row.prompt.label}`);
    }
    const key = `${name}/${arm}`;
    const cell = out.get(key) ?? { name, arm, rows: [] };
    cell.rows.push(row);
    out.set(key, cell);
  }
  return out;
}

const errored = (row: Row) => row.failureReason === ERRORED;

/** Grader verdicts by `metric`, or assertion type without one, numbered when a name repeats. */
function graders(row: Row) {
  if (errored(row)) {
    return [];
  }
  const seen = new Map<string, number>();
  return (row.gradingResult?.componentResults ?? []).map((c, i) => {
    const base = c.assertion?.metric ?? c.assertion?.type ?? `assertion-${i}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const weight = c.assertion?.weight ?? 1;
    return {
      name: n === 1 ? base : `${base}-${n}`,
      passed: c.pass,
      weight,
      scored: weight !== 0,
      explanation: c.reason,
    };
  });
}

const reply = (row: Row): string | undefined => {
  const output = row.response?.output;
  return output === undefined || typeof output === "string" ? output : JSON.stringify(output);
};

/** promptfoo writes 0 tokens and cost for a provider that reports neither, so 0 is unmeasured. */
function measure(row: Row) {
  if (errored(row)) {
    return {};
  }
  return {
    words: reply(row)?.split(/\s+/).filter(Boolean).length,
    seconds:
      row.response?.cached || row.latencyMs === undefined ? undefined : row.latencyMs / 1000,
    tokens: row.response?.tokenUsage?.completion || undefined,
    cost: row.cost || undefined,
  };
}

/** Copies the working-tree suite, so a run at a ref never touches the user's files. */
async function stage(suite: string): Promise<{ root: string; dir: string }> {
  const root = await mkdtemp(join(tmpdir(), "promptfoo-adapter-"));
  const dir = join(root, "suite");
  await cp(suite, dir, {
    recursive: true,
    verbatimSymlinks: true,
    filter: async (source) => {
      if ([".git", "node_modules", "results", "runs"].includes(relative(suite, source))) {
        return false;
      }
      const stat = await lstat(source);
      return stat.isFile() || stat.isDirectory() || stat.isSymbolicLink();
    },
  });
  if (await lstat(join(suite, "node_modules")).catch(() => undefined)) {
    await $`ln -s ${join(suite, "node_modules")} ${join(dir, "node_modules")}`.quiet();
  }
  return { root, dir };
}

/** Runs `promptfoo eval` on one config in `cwd`, and throws unless it stored a result. */
async function evaluate(cwd: string, file: string, output: string, args: string[]) {
  await mkdir(dirname(output), { recursive: true });
  const proc = Bun.spawn(
    ["promptfoo", "eval", "-c", join(cwd, file), "--output", output, "--no-cache", "--no-share", ...args],
    {
      cwd,
      env: { ...process.env, PROMPTFOO_DISABLE_TELEMETRY: "1", PROMPTFOO_DISABLE_UPDATE: "1" },
      stdio: ["inherit", "inherit", "inherit"],
    },
  );
  const code = await proc.exited;
  if (!EXIT_OK.includes(code) || !(await Bun.file(output).exists())) {
    throw new Error(`promptfoo eval exited ${code}, expected a result at ${output}`);
  }
}

const adapter: Adapter = {
  name: "promptfoo",

  async run(suiteArg, { ref, label, remove, args }) {
    const owned = args.find((a) => /^(-c|-o|--config|--output)(=|$)/.test(a));
    if (owned !== undefined) {
      throw new Error(`the adapter sets ${owned}, so it cannot pass through`);
    }
    const suite = suiteDir(suiteArg);
    const { root, dir } = await stage(suite);
    try {
      if (ref !== undefined) {
        const system = (await config(dir)).defaultTest?.vars?.system;
        if (typeof system !== "string" || !system.startsWith("file://")) {
          throw new Error("defaultTest.vars.system names no file to read at a ref");
        }
        const artifact = system.slice("file://".length);
        const text = await $`git -C ${suite} show ${`${ref}:./${artifact}`}`.quiet().arrayBuffer();
        await Bun.write(join(dir, artifact), text);
      }
      if (remove !== undefined && remove.length > 0) {
        const repo = (await $`git -C ${suite} rev-parse --show-toplevel`.text()).trim();
        for (const path of remove) {
          const inside = relative(suite, resolve(repo, path));
          if (inside === "" || inside === ".." || inside.startsWith(`..${sep}`)) {
            throw new Error(`cannot remove ${path}: not a path inside the suite`);
          }
          await rm(join(dir, inside), { recursive: true });
        }
      }
      const suffix = (label ?? ref)?.replaceAll("/", "-");
      const stamp = new Date().toISOString().replaceAll(":", "-");
      const name = suffix === undefined ? stamp : `${stamp}-${suffix}`;
      const output = join(suite, "results", `${name}.json`);
      await evaluate(dir, CONFIG, output, args);
      const failed = (await load(output)).results.results.filter(errored);
      if (failed.length > 0) {
        throw new Error(
          `${failed.length} runs errored, and compare.ts leaves them out. Results in ${output}:\n` +
            failed.map((r) => `  ${r.testCase.description}/${ARMS[r.prompt.label]}: ${r.error}`).join("\n"),
        );
      }
      return output;
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  },

  async read(path) {
    const cases = new Map<string, Loaded["result"]["cases"][number]>();
    const measured: Loaded["measured"] = new Map();
    for (const [key, { name, arm, rows }] of cells((await load(path)).results.results)) {
      const entry = cases.get(name) ?? { name, arms: {} };
      entry.arms[arm] = rows.map((row) => ({
        score: errored(row) ? null : row.score,
        graders: graders(row),
        error: errored(row) ? (row.error ?? "promptfoo error") : null,
        costUsd: row.cost || null,
      }));
      cases.set(name, entry);
      measured.set(key, rows.map(measure));
    }
    return { result: { cases: [...cases.values()] }, measured };
  },

  async tags(suite) {
    const { tests, defaultTest } = await config(suiteDir(suite));
    return new Map(
      tests.map((t) => [t.description!, t.metadata?.tags ?? defaultTest?.metadata?.tags ?? []]),
    );
  },

  /**
   * Replays each stored reply through a local provider under the current assertions, so no session
   * runs. The verdicts are written over a copy of the stored result.
   */
  async rescore(suiteArg, path) {
    const stored = await load(path);
    const grouped = cells(stored.results.results);
    const { root, dir } = await stage(suiteDir(suiteArg));
    try {
      const { tests, defaultTest = {} } = await config(dir);
      const byName = new Map(tests.map((t) => [t.description, t]));
      // A case no longer in the suite keeps its recorded verdicts, as does an errored run.
      const targets = [...grouped.values()].flatMap(({ name, arm, rows }) =>
        rows.flatMap((row, n) => {
          const test = byName.get(name);
          return test === undefined || errored(row) ? [] : [{ name, arm, row, n, test }];
        }),
      );
      const replay = targets.map(({ name, test }, i) => {
        const assert = [...(defaultTest.assert ?? []), ...(test.assert ?? [])];
        // A replay has no real latency or trace, so these would flip on nothing.
        const unfit = assert.find((a) => /^(not-)?(latency|cost|trace-)/.test(a.type));
        if (unfit !== undefined) {
          throw new Error(`cannot re-score a ${unfit.type} assertion from a stored reply`);
        }
        return {
          description: name,
          vars: { ...defaultTest.vars, ...test.vars, replay_index: i },
          options: { ...defaultTest.options, ...test.options, disableVarExpansion: true },
          assert,
        };
      });
      // The provider returns replies by index, so a reply is never rendered as a template.
      await Bun.write(join(dir, "replies.json"), JSON.stringify(targets.map((t) => t.row.response?.output)));
      await Bun.write(
        join(dir, "replay.mjs"),
        `import { readFileSync } from "node:fs";
const replies = JSON.parse(readFileSync(new URL("./replies.json", import.meta.url), "utf8"));
export default class Replay {
  id() { return "replay"; }
  async callApi(_prompt, context) { return { output: replies[context.vars.replay_index] }; }
}
`,
      );
      await Bun.write(
        join(dir, "replay.json"),
        JSON.stringify({ prompts: ["replay"], providers: ["file://replay.mjs"], tests: replay }),
      );
      const output = join(root, "replayed.json");
      await evaluate(dir, "replay.json", output, ["--repeat", "1"]);

      const graded = new Map(
        (await load(output)).results.results.map((r) => [Number(r.testCase.vars?.replay_index), r]),
      );
      const flips: Flip[] = [];
      for (const [i, { name, arm, row, n }] of targets.entries()) {
        const next = graded.get(i);
        if (next === undefined || errored(next) || next.gradingResult == null) {
          throw new Error(`re-scoring ${name}/${arm}/${n} failed: ${next?.error ?? "no result"}`);
        }
        const was = new Map(graders(row).map((g) => [g.name, g.passed]));
        const { gradingResult, success, score, failureReason, namedScores, error } = next;
        Object.assign(row, { gradingResult, success, score, failureReason, namedScores, error });
        const now = new Map(graders(row).map((g) => [g.name, g.passed]));
        for (const grader of new Set([...was.keys(), ...now.keys()])) {
          if (was.get(grader) !== now.get(grader)) {
            flips.push({ grader: `${name}/${grader}`, run: `${name}-${arm}-${n}`, passed: now.get(grader) });
          }
        }
      }
      // The summaries describe the old verdicts.
      delete stored.repeatStability;
      delete stored.results.stats;
      for (const prompt of stored.results.prompts ?? []) {
        delete prompt.metrics;
      }
      const rescored = `${path.replace(/\.json$/, "")}-regraded.json`;
      await Bun.write(rescored, JSON.stringify(stored, null, 2));
      return { path: rescored, flips };
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  },

  /** promptfoo stores no tool calls for this provider, so `calls` is always empty. */
  async traces(path) {
    const out = new Map<string, Transcript[]>();
    for (const [key, { rows }] of cells((await load(path)).results.results)) {
      out.set(key, rows.map((row) => ({ reply: reply(row), calls: [] })));
    }
    return out;
  },

  label: (path) => basename(path, ".json"),
};

export default adapter;
