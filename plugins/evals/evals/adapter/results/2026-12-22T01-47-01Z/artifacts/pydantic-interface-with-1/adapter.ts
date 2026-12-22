import { lstatSync, mkdtempSync, readdirSync } from "node:fs";
import { cp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { $ } from "bun";
// Types only: the package's dependencies don't resolve from this directory.
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";

type RunInput = Loaded["result"]["cases"][number]["arms"][string][number];
type GraderInput = NonNullable<RunInput["graders"]>[number];
type Flips = Awaited<ReturnType<Adapter["rescore"]>>["flips"];

/** The artifact under test, relative to the suite. */
const PROMPT = "prompt.txt";
/** Holds one directory per stored run, each with a `reports/`. */
const RUNS = "runs";
const EXPERIMENTS = ["with", "without"];
const PYTHON = ["uv", "run", "--with", "pydantic-evals", "--with", "pydantic-ai", "python"];

/** What a run's evaluators produced, as pydantic-evals serializes it. */
interface Verdicts {
  /** Boolean results. Numeric `scores` and string `labels` have no pass or fail, so none is a grader. */
  assertions: Record<string, { value: boolean; reason?: string | null }>;
  scores: Record<string, unknown>;
  labels: Record<string, unknown>;
  /** Evaluators that threw. */
  evaluator_failures?: { name: string; error_message: string }[];
}

interface Named {
  name: string;
  /** The case's own name under `repeat`, where `name` gains a ` [1/2]` suffix. */
  source_case_name?: string | null;
}

interface ReportCase extends Named, Verdicts {
  output: unknown;
  metrics: Record<string, number>;
  attributes: Record<string, unknown>;
  task_duration: number;
}

/** A run whose task threw, which pydantic-evals keeps apart from the graded ones. */
interface ReportFailure extends Named {
  error_message: string;
}

/** The parts of a serialized `EvaluationReport` read here. */
interface Report {
  /** The experiment, which is the arm. */
  name: string;
  cases: ReportCase[];
  failures?: ReportFailure[];
}

type Entry = { ok: true; run: ReportCase } | { ok: false; run: ReportFailure };

/** One case on one arm, its runs in repeat order. */
interface Cell {
  case: string;
  arm: string;
  entries: Entry[];
}

/** Report files in a directory, sorted. */
function jsonFiles(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .toSorted()
      .map((f) => join(dir, f));
  } catch {
    return [];
  }
}

/**
 * The reports a path names: a run directory holding `reports/`, a directory of reports, or one
 * report file, which stands for its arm alone so that passing both files counts each run once.
 */
async function readReports(path: string): Promise<[file: string, report: Report][]> {
  const root = resolve(path);
  const nested = jsonFiles(join(root, "reports"));
  const files = root.endsWith(".json") ? [root] : nested.length > 0 ? nested : jsonFiles(root);
  if (files.length === 0) {
    throw new Error(`No report JSON in ${root} or ${join(root, "reports")}`);
  }
  return Promise.all(
    files.map(async (file): Promise<[string, Report]> => {
      const report = (await Bun.file(file).json()) as Partial<Report> | null;
      if (typeof report?.name !== "string" || !Array.isArray(report.cases)) {
        throw new Error(`${file} is not a pydantic-evals EvaluationReport`);
      }
      return [file, report as Report];
    }),
  );
}

const caseName = (run: Named) => run.source_case_name ?? run.name;

function repeatIndex(run: Named): number {
  return run.source_case_name == null ? 0 : Number(/ \[(\d+)\/\d+\]$/.exec(run.name)?.[1] ?? 0);
}

/** Groups reports into cells, with each failed run back in its place among the repeats. */
function cells(reports: Report[]): Cell[] {
  const found = new Map<string, Cell>();
  for (const report of reports) {
    const entries: Entry[] = [
      ...report.cases.map((run) => ({ ok: true as const, run })),
      ...(report.failures ?? []).map((run) => ({ ok: false as const, run })),
    ];
    for (const entry of entries) {
      const name = caseName(entry.run);
      const key = `${name}/${report.name}`;
      const cell = found.get(key) ?? { case: name, arm: report.name, entries: [] };
      cell.entries.push(entry);
      found.set(key, cell);
    }
  }
  for (const cell of found.values()) {
    cell.entries.sort((a, b) => repeatIndex(a.run) - repeatIndex(b.run));
  }
  return [...found.values()];
}

function toRun(entry: Entry): RunInput {
  if (!entry.ok) {
    return { score: null, graders: [], error: entry.run.error_message || "task failed" };
  }
  const { assertions, evaluator_failures: threw = [], metrics } = entry.run;
  const verdicts = Object.entries(assertions);
  const graders: GraderInput[] = [
    ...verdicts.map(([name, a]) => ({ name, passed: a.value, explanation: a.reason ?? null })),
    // The prefix is how the climb tooling knows to leave the run out rather than fail it.
    ...threw.map((f) => ({
      name: f.name,
      passed: false,
      explanation: `grader threw: ${f.error_message}`,
    })),
  ];
  const passed = verdicts.filter(([, a]) => a.value).length;
  return {
    score: verdicts.length === 0 ? null : passed / verdicts.length,
    graders,
    costUsd: metrics.cost ?? null,
    turns: metrics.requests ?? null,
  };
}

function reply(entry: Entry): string | undefined {
  if (!entry.ok) {
    return undefined;
  }
  const { output } = entry.run;
  return typeof output === "string" ? output : JSON.stringify(output);
}

/** `metrics` holds usage only when the agent is instrumented, so those measures may be absent. */
function measure(entry: Entry) {
  if (!entry.ok) {
    return {};
  }
  const { metrics, task_duration } = entry.run;
  return {
    words: reply(entry)?.split(/\s+/).filter(Boolean).length,
    turns: metrics.requests,
    seconds: task_duration,
    tokens: metrics.output_tokens,
    cost: metrics.cost,
  };
}

/** The suite directory, from itself or a file such as `cases.py` in it. */
const suiteDir = (suite: string) => (suite.endsWith(".py") ? dirname(resolve(suite)) : resolve(suite));

/** Keeps stdout for the JSON answer, whatever the suite prints on import. */
const PRELUDE = `
import json, sys
answer, sys.stdout = sys.stdout, sys.stderr
from cases import dataset
cases = {case.name or f"Case {i}": case for i, case in enumerate(dataset.cases, 1)}
`;

const TAGS = `${PRELUDE}
json.dump({name: (case.metadata or {}).get("tags", []) for name, case in cases.items()}, answer)
`;

/**
 * Evaluates each stored output through pydantic-evals with a task that returns it, so no model
 * is asked again. Evaluators see the stored duration, metrics, and attributes, not the replay's.
 * Answers null for a case the suite no longer has.
 */
const RESCORE = `${PRELUDE}
import copy, dataclasses
from pydantic import TypeAdapter
from pydantic_evals import Case, Dataset
from pydantic_evals.reporting import EvaluationReport

def recorded(evaluator, facts):
    clone = copy.copy(evaluator)
    clone.evaluate = lambda ctx: evaluator.evaluate(dataclasses.replace(ctx, **facts))
    return clone

def rescore(run):
    case = cases.get(run["case"])
    if case is None:
        return None

    async def task(_):
        return run["output"]

    replay = Dataset(
        name="rescore",
        cases=[
            Case(
                name=run["case"],
                inputs=case.inputs,
                metadata=case.metadata,
                expected_output=case.expected_output,
                evaluators=tuple(recorded(e, run["facts"]) for e in case.evaluators),
            )
        ],
        evaluators=[recorded(e, run["facts"]) for e in dataset.evaluators],
    )
    report = replay.evaluate_sync(task, name="rescore", max_concurrency=1, progress=False)
    [graded] = json.loads(TypeAdapter(EvaluationReport).dump_json(report))["cases"]
    keys = ("assertions", "scores", "labels", "evaluator_failures")
    return {key: graded[key] for key in keys if key in graded}

json.dump([rescore(run) for run in json.load(sys.stdin)], answer)
`;

/** Runs a script from the suite directory, which puts `cases.py` on its path, and parses its answer. */
async function python(suite: string, script: string, input: unknown = null): Promise<unknown> {
  const proc = Bun.spawn([...PYTHON, "-c", script], {
    cwd: suite,
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
    stdin: new Blob([JSON.stringify(input)]),
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) {
    throw new Error(`Python exited ${code} loading the suite in ${suite}:\n${err.trim()}`);
  }
  return JSON.parse(out);
}

/** Copies the suite's files, as the working tree has them, leaving out ignored files and stored runs. */
async function stageSuite(suite: string, into: string): Promise<void> {
  const listed = await $`git ls-files -z --cached --others --exclude-standard`.cwd(suite).text();
  const files = listed.split("\0").filter((f) => {
    const stat = f === "" ? undefined : lstatSync(join(suite, f), { throwIfNoEntry: false });
    return !f.startsWith(`${RUNS}/`) && (stat?.isFile() || stat?.isSymbolicLink());
  });
  await Promise.all(files.map((f) => cp(join(suite, f), join(into, f))));
}

async function promptAt(suite: string, ref: string): Promise<Uint8Array> {
  const shown = await $`git show ${`${ref}:./${PROMPT}`}`.cwd(suite).quiet().nothrow();
  if (shown.exitCode !== 0) {
    throw new Error(`Cannot read ${PROMPT} at ${ref}: ${shown.stderr.toString().trim()}`);
  }
  return shown.stdout;
}

/** Each run's verdicts by `<case>-<arm>-<n>`. An evaluator that threw gave none. */
function verdictsByRun(reports: Report[]) {
  return new Map(
    cells(reports).flatMap((cell) =>
      cell.entries.map((entry, n) => {
        const assertions = entry.ok ? Object.entries(entry.run.assertions) : [];
        const passed = new Map(assertions.map(([name, a]) => [name, a.value]));
        return [`${cell.case}-${cell.arm}-${n}`, { case: cell.case, passed }] as const;
      }),
    ),
  );
}

function diff(before: Report[], after: Report[]): Flips {
  const now = verdictsByRun(after);
  return [...verdictsByRun(before)].flatMap(([run, was]) => {
    const is = now.get(run)?.passed ?? new Map<string, boolean>();
    return [...new Set([...was.passed.keys(), ...is.keys()])]
      .filter((name) => was.passed.get(name) !== is.get(name))
      .map((name) => ({ grader: `${was.case}/${name}`, run, passed: is.get(name) }));
  });
}

/** pydantic-evals: a run is a directory of `EvaluationReport` JSON files, one per experiment. */
const adapter: Adapter = {
  name: "pydantic-evals",

  // Runs in a copy, since run_evals.py reads prompt.txt from its working directory. Only the
  // prompt comes from `ref`, so every ref is graded by the working tree's cases and evaluators.
  async run(suiteArg, { ref, label, remove = [], args }) {
    if (remove.length > 0) {
      throw new Error(
        `Cannot remove ${remove.join(", ")}: ${PROMPT} is the only artifact, and the "without" experiment already runs without it`,
      );
    }
    const suite = suiteDir(suiteArg);
    const prompt = ref === undefined ? undefined : await promptAt(suite, ref);
    const stamp = new Date().toISOString().replaceAll(":", "-");
    const suffix = (label ?? ref)?.replaceAll("/", "-");
    const output = join(suite, RUNS, suffix === undefined ? stamp : `${stamp}-${suffix}`);
    const reports = join(output, "reports");

    const staged = mkdtempSync(join(tmpdir(), "pydantic-evals-"));
    let code: number;
    try {
      await stageSuite(suite, staged);
      if (prompt !== undefined) {
        await Bun.write(join(staged, PROMPT), prompt);
      }
      // `--out` goes last so a passed one can't move the result away from the returned path.
      const proc = Bun.spawn([...PYTHON, "run_evals.py", ...args, "--out", reports], {
        cwd: staged,
        stdio: ["inherit", "inherit", "inherit"],
      });
      code = await proc.exited;
    } finally {
      await rm(staged, { recursive: true, force: true });
    }
    if (code !== 0) {
      throw new Error(`run_evals.py exited ${code}, any results are in ${output}`);
    }
    const stored = (await readReports(output)).map(([, report]) => report);
    const missing = EXPERIMENTS.filter((name) => !stored.some((r) => r.name === name));
    if (missing.length > 0) {
      throw new Error(`run_evals.py wrote no ${missing.join(" or ")} report in ${reports}`);
    }
    // pydantic-evals records a task or evaluator that threw and still exits 0.
    const errors = cells(stored).flatMap((cell) =>
      cell.entries.flatMap((entry, n) => {
        const threw = entry.ok
          ? (entry.run.evaluator_failures ?? []).map((f) => `${f.name}: ${f.error_message}`)
          : [entry.run.error_message];
        return threw.map((error) => `  ${cell.case}/${cell.arm}/${n}: ${error}`);
      }),
    );
    if (errors.length > 0) {
      throw new Error(
        [`Errors in runs that compare.ts leaves out, results in ${output}:`, ...errors].join("\n"),
      );
    }
    return output;
  },

  async read(path) {
    const found = cells((await readReports(path)).map(([, report]) => report));
    const cases = new Map<string, Record<string, RunInput[]>>();
    for (const cell of found) {
      cases.set(cell.case, { ...cases.get(cell.case), [cell.arm]: cell.entries.map(toRun) });
    }
    return {
      result: { cases: [...cases].map(([name, arms]) => ({ name, arms })) },
      measured: new Map(found.map((c) => [`${c.case}/${c.arm}`, c.entries.map(measure)])),
    };
  },

  async tags(suite) {
    const tags = (await python(suiteDir(suite), TAGS)) as Record<string, string[]>;
    return new Map(Object.entries(tags));
  },

  async rescore(suite, path) {
    const stored = await readReports(path);
    const input = stored.flatMap(([, report]) =>
      report.cases.map((run) => ({
        case: caseName(run),
        output: run.output,
        facts: {
          duration: run.task_duration,
          metrics: run.metrics,
          attributes: run.attributes,
        },
      })),
    );
    const fresh = (await python(suiteDir(suite), RESCORE, input)) as (Verdicts | null)[];
    let next = 0;
    // A case gone from the suite keeps its recorded verdicts.
    const after = stored.map(([file, report]): [string, Report] => [
      file,
      { ...report, cases: report.cases.map((run) => ({ ...run, ...fresh[next++] })) },
    ]);

    const root = resolve(path);
    const from = root.endsWith(".json") ? dirname(root) : root;
    const out = `${from}-regraded`;
    if (from === root) {
      await rm(out, { recursive: true, force: true });
    }
    await Promise.all(
      after.map(([file, report]) =>
        Bun.write(join(out, file.slice(from.length)), JSON.stringify(report, null, 2)),
      ),
    );
    return {
      path: from === root ? out : join(out, basename(root)),
      flips: diff(
        stored.map(([, report]) => report),
        after.map(([, report]) => report),
      ),
    };
  },

  // The agent in run_evals.py has no tools, and a report would not record a call to one.
  async traces(path) {
    const found = cells((await readReports(path)).map(([, report]) => report));
    return new Map(
      found.map((cell) => [
        `${cell.case}/${cell.arm}`,
        cell.entries.map((entry): Transcript => ({ reply: reply(entry), calls: [] })),
      ]),
    );
  },

  /** The run directory's name, since every run's reports sit in a `reports/`. */
  label(path) {
    const root = resolve(path);
    const dir = root.endsWith(".json") ? dirname(root) : root;
    return basename(dir.replace(/\/reports(?=(-regraded)*$)/, ""));
  },
};

export default adapter;
