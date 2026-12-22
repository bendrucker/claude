import { existsSync } from "node:fs";
import { cp, mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { $ } from "bun";
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";
import type { Measured } from "./evals/trace";

/** The file under test, which `run_evals.py` reads from its working directory. */
const ARTIFACT = "prompt.txt";
/** `run_evals.py` writes one `<arm>.json` report per arm. */
const ARMS = ["with", "without"] as const;
/** The README's command, up to the script. */
const PYTHON = ["uv", "run", "--with", "pydantic-evals", "--with", "pydantic-ai", "python"];
/** Suite entries a staged copy leaves out. */
const UNSTAGED = new Set([".git", ".venv", "node_modules", "__pycache__", "runs", "reports"]);

/** The fields this file reads from a report's `ReportCase`, one per run. */
interface ReportCase {
  /** `<case> [<n>/<repeats>]` under `repeat`, the bare case name otherwise. */
  name: string;
  source_case_name?: string | null;
  output: unknown;
  /** Filled from the model spans, so empty unless the run was instrumented. */
  metrics?: Record<string, number>;
  /** Boolean verdicts by evaluator, with repeated names already suffixed `_2`, `_3`. */
  assertions: Record<string, { value: boolean; reason?: string | null }>;
  /** Evaluators that raised. */
  evaluator_failures?: { name: string; error_message: string }[];
  task_duration: number;
}

/** A run whose task raised, which the report lists apart from its cases. */
interface ReportFailure {
  name: string;
  source_case_name?: string | null;
  error_message: string;
}

interface Report {
  cases: ReportCase[];
  failures?: ReportFailure[];
}

type StoredRun = ReportCase | ReportFailure;
type LoadedRun = Loaded["result"]["cases"][number]["arms"][string][number];

const failed = (run: StoredRun): run is ReportFailure => "error_message" in run;

/** A stored result's directory, from itself or a report inside it. */
const resultDir = (path: string) => {
  const full = resolve(path);
  return full.endsWith(".json") ? dirname(full) : full;
};

/** Where a stored result keeps its reports: `<dir>/reports`, or the directory itself. */
function reportsDir(path: string): string {
  const dir = resultDir(path);
  const found = [join(dir, "reports"), dir].find((d) =>
    ARMS.some((arm) => existsSync(join(d, `${arm}.json`))),
  );
  if (found === undefined) {
    throw new Error(`No ${ARMS.map((arm) => `${arm}.json`).join(" or ")} in ${dir}`);
  }
  return found;
}

/** Every case's runs by arm, in repeat order, with failed runs in their place. */
async function stored(path: string): Promise<Map<string, Record<string, StoredRun[]>>> {
  const dir = reportsDir(path);
  const cases = new Map<string, Record<string, StoredRun[]>>();
  for (const arm of ARMS) {
    const file = Bun.file(join(dir, `${arm}.json`));
    if (!(await file.exists())) {
      continue;
    }
    const report: Report = await file.json();
    const repeat = (run: StoredRun) => Number(/ \[(\d+)\/\d+\]$/.exec(run.name)?.[1] ?? 1);
    const runs = [...report.cases, ...(report.failures ?? [])];
    for (const run of runs.toSorted((a, b) => repeat(a) - repeat(b))) {
      const name = run.source_case_name ?? run.name;
      const arms = cases.get(name) ?? {};
      (arms[arm] ??= []).push(run);
      cases.set(name, arms);
    }
  }
  return cases;
}

const replyOf = (run: ReportCase) =>
  typeof run.output === "string" ? run.output : JSON.stringify(run.output);

/**
 * One run as the climb tooling reads it, scored by its assertion pass rate as pydantic-evals
 * averages it. Numeric `scores` and `labels` have no pass or fail, so they are left out.
 */
function loadRun(run: StoredRun): LoadedRun {
  if (failed(run)) {
    return { error: run.error_message, graders: [] };
  }
  const verdicts = Object.entries(run.assertions).map(([name, { value, reason }]) => ({
    name,
    passed: value,
    explanation: reason,
  }));
  // `runError` in evals/result.ts looks for this prefix, and leaves the run out of the pool.
  const threw = (run.evaluator_failures ?? []).map((f) => ({
    name: f.name,
    passed: false,
    explanation: `grader threw: ${f.error_message}`,
  }));
  const graded = threw.length === 0 && verdicts.length > 0;
  return {
    graders: [...verdicts, ...threw],
    ...(graded ? { score: verdicts.filter((v) => v.passed).length / verdicts.length } : {}),
    costUsd: run.metrics?.cost,
    turns: run.metrics?.requests,
  };
}

function measure(run: StoredRun): Measured {
  if (failed(run)) {
    return {};
  }
  return {
    words: replyOf(run)?.split(/\s+/).filter(Boolean).length,
    turns: run.metrics?.requests,
    seconds: run.task_duration,
    tokens: run.metrics?.output_tokens,
    cost: run.metrics?.cost,
  };
}

async function read(path: string): Promise<Loaded> {
  const cases = [...(await stored(path))];
  return {
    result: {
      cases: cases.map(([name, arms]) => ({
        name,
        arms: Object.fromEntries(
          Object.entries(arms).map(([arm, runs]) => [arm, runs.map(loadRun)]),
        ),
      })),
    },
    measured: new Map(
      cases.flatMap(([name, arms]) =>
        Object.entries(arms).map(([arm, runs]) => [`${name}/${arm}`, runs.map(measure)] as const),
      ),
    ),
  };
}

/** Runs a Python snippet from the suite directory, where it can import `cases`. */
async function python(suite: string, code: string, args: string[] = []): Promise<string> {
  const proc = Bun.spawn([...PYTHON, "-c", code, ...args], {
    cwd: resolve(suite),
    env: process.env,
    stdio: ["ignore", "pipe", "inherit"],
  });
  const [out, exit] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
  if (exit !== 0) {
    throw new Error(`The suite's Python exited ${exit} in ${resolve(suite)}, with its error above`);
  }
  return out;
}

const TAGS = `
import contextlib, json, sys

with contextlib.redirect_stdout(sys.stderr):
    from cases import dataset

print(json.dumps({
    case.name or f"Case {i}": list((case.metadata or {}).get("tags", []))
    for i, case in enumerate(dataset.cases, 1)
}))
`;

/**
 * Puts each stored output back through pydantic-evals, with a task that replays it in place of
 * the agent, and swaps the new verdicts into a copy of the report. The evaluators and expected
 * output are the suite's current ones. The inputs, metrics, and duration are the stored run's.
 * A run whose task failed, or whose case has left the suite, keeps what it recorded.
 */
const RESCORE = `
import copy, dataclasses, json, sys
from pathlib import Path

from pydantic import TypeAdapter
from pydantic_evals import Case, Dataset, increment_eval_metric, set_eval_attribute
from pydantic_evals.reporting import EvaluationReport

from cases import dataset

source, out = map(Path, sys.argv[1:])
cases = {case.name or f"Case {i}": case for i, case in enumerate(dataset.cases, 1)}


def timed(evaluator, duration):
    """The evaluator, shown the stored duration rather than the replay's."""
    evaluator = copy.copy(evaluator)
    evaluate = evaluator.evaluate_async

    async def evaluate_async(ctx):
        return await evaluate(dataclasses.replace(ctx, duration=duration))

    evaluator.evaluate_async = evaluate_async
    return evaluator


def rescore(run):
    case = cases.get(run.get("source_case_name") or run["name"])
    if case is None:
        return run

    async def replay(_):
        for name, value in (run.get("attributes") or {}).items():
            set_eval_attribute(name, value)
        for name, value in (run.get("metrics") or {}).items():
            increment_eval_metric(name, value)
        return run["output"]

    report = Dataset(
        name=dataset.name,
        cases=[
            Case(
                name=case.name,
                inputs=run["inputs"],
                metadata=case.metadata,
                expected_output=case.expected_output,
                evaluators=[timed(e, run["task_duration"]) for e in case.evaluators],
            )
        ],
        evaluators=[timed(e, run["task_duration"]) for e in dataset.evaluators],
    ).evaluate_sync(replay, progress=False)
    [fresh] = TypeAdapter(EvaluationReport).dump_python(report, mode="json")["cases"]
    verdicts = ("assertions", "scores", "labels", "evaluator_failures")
    return {**run, **{key: fresh[key] for key in verdicts if key in fresh}}


out.mkdir(parents=True, exist_ok=True)
for arm in ("with", "without"):
    # A copy left by an earlier rescore must not stand in for an arm this result lacks.
    (out / f"{arm}.json").unlink(missing_ok=True)
    if not (source / f"{arm}.json").exists():
        continue
    report = json.loads((source / f"{arm}.json").read_text(encoding="utf-8"))
    # Report-level analyses summarize the old verdicts.
    report = {**report, "cases": [rescore(run) for run in report["cases"]], "analyses": []}
    (out / f"{arm}.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
`;

/** Each run's verdicts by `<case>-<arm>-<n>`, without those of evaluators that raised. */
async function verdicts(path: string) {
  const runs = new Map<string, { name: string; verdicts: Map<string, boolean> }>();
  for (const [name, arms] of await stored(path)) {
    for (const [arm, list] of Object.entries(arms)) {
      for (const [n, run] of list.entries()) {
        const found = failed(run) ? [] : Object.entries(run.assertions);
        runs.set(`${name}-${arm}-${n}`, {
          name,
          verdicts: new Map(found.map(([grader, a]) => [grader, a.value])),
        });
      }
    }
  }
  return runs;
}

async function changed(before: string, after: string): Promise<Flip[]> {
  const [was, now] = await Promise.all([verdicts(before), verdicts(after)]);
  return [...was].flatMap(([run, { name, verdicts: old }]) => {
    const fresh = now.get(run)?.verdicts ?? new Map<string, boolean>();
    return [...new Set([...old.keys(), ...fresh.keys()])]
      .filter((grader) => old.get(grader) !== fresh.get(grader))
      .map((grader) => ({ grader: `${name}/${grader}`, run, passed: fresh.get(grader) }));
  });
}

/** Copies the working-tree suite to a temp directory, with the artifact as it stood at a ref. */
async function stage(suite: string, ref: string): Promise<string> {
  const shown = await $`git -C ${suite} show ${`${ref}:./${ARTIFACT}`}`.quiet().nothrow();
  if (shown.exitCode !== 0) {
    throw new Error(`Can't read ${ARTIFACT} at ${ref}: ${shown.stderr.toString().trim()}`);
  }
  const dir = await mkdtemp(join(tmpdir(), "pydantic-evals-"));
  try {
    await cp(suite, dir, {
      recursive: true,
      filter: async (path) => {
        if (path === suite) {
          return true;
        }
        const entry = await stat(path).catch(() => undefined);
        return !UNSTAGED.has(basename(path)) && (entry?.isFile() || entry?.isDirectory()) === true;
      },
    });
    // Removed first, since a write to a symlinked artifact would land in the working tree.
    await rm(join(dir, ARTIFACT), { force: true });
    await Bun.write(join(dir, ARTIFACT), shown.stdout);
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
  return dir;
}

/**
 * The pydantic-evals suite in this directory. A stored result is `runs/<name>/`, holding
 * `reports/with.json` and `reports/without.json`. Any of the three paths reads as that result.
 */
const adapter: Adapter = {
  name: "pydantic-evals",

  async run(suiteArg, { ref, label, remove, args }) {
    if (remove !== undefined && remove.length > 0) {
      throw new Error(`--remove needs staged plugins, and this suite only loads ${ARTIFACT}`);
    }
    if (args.some((arg) => arg === "--out" || arg.startsWith("--out="))) {
      throw new Error("The adapter sets --out, use --label to name the stored result");
    }
    const suite = resolve(suiteArg);
    const stamp = new Date().toISOString().replaceAll(":", "-");
    const suffix = (label ?? ref)?.replaceAll("/", "-");
    const dir = join(suite, "runs", suffix === undefined ? stamp : `${stamp}-${suffix}`);
    const reports = join(dir, "reports");

    const cwd = ref === undefined ? suite : await stage(suite, ref);
    try {
      const proc = Bun.spawn([...PYTHON, "run_evals.py", "--out", reports, ...args], {
        cwd,
        env: process.env,
        stdio: ["inherit", "inherit", "inherit"],
      });
      const code = await proc.exited;
      if (code !== 0) {
        throw new Error(`run_evals.py exited ${code}, with any finished reports in ${reports}`);
      }
    } finally {
      if (cwd !== suite) {
        await rm(cwd, { recursive: true, force: true });
      }
    }
    const missing = ARMS.filter((arm) => !existsSync(join(reports, `${arm}.json`)));
    if (missing.length > 0) {
      throw new Error(`run_evals.py wrote no ${missing.join(" or ")} report in ${reports}`);
    }

    // pydantic-evals exits clean when a task or an evaluator raises.
    const errors = [...(await stored(dir))].flatMap(([name, arms]) =>
      Object.entries(arms).flatMap(([arm, runs]) =>
        runs.flatMap((run, n) => {
          const messages = failed(run)
            ? [run.error_message]
            : (run.evaluator_failures ?? []).map((f) => `${f.name}: ${f.error_message}`);
          return messages.length > 0 ? [`  ${name}/${arm}/${n}: ${messages.join(", ")}`] : [];
        }),
      ),
    );
    if (errors.length > 0) {
      console.error(
        [`${errors.length} runs errored, and compare.ts leaves them out:`, ...errors].join("\n"),
      );
    }
    return dir;
  },

  read,

  // The tags live in Python objects, so this imports cases.py rather than parsing it.
  async tags(suite) {
    const tags: Record<string, string[]> = JSON.parse(await python(suite, TAGS));
    return new Map(Object.entries(tags));
  },

  async rescore(suite, path) {
    const dir = resultDir(path);
    const source = reportsDir(path);
    const out = `${dir}-regraded`;
    await python(suite, RESCORE, [source, source === dir ? out : join(out, "reports")]);
    return { path: out, flips: await changed(dir, out) };
  },

  // `run_evals.py` gives the agent no tools, so no run has calls. A report wouldn't record them,
  // so an agent that gains tools needs them stored before this can list them.
  async traces(path) {
    const cells = new Map<string, Transcript[]>();
    for (const [name, arms] of await stored(path)) {
      for (const [arm, runs] of Object.entries(arms)) {
        cells.set(
          `${name}/${arm}`,
          runs.map((run) => ({ reply: failed(run) ? undefined : replyOf(run), calls: [] })),
        );
      }
    }
    return cells;
  },

  // `runs/seen/reports/with.json`, `runs/seen/reports`, and `runs/seen` are all "seen".
  label(path) {
    const dir = resultDir(path);
    return basename(dir).replace(/^reports(?=$|-regraded)/, basename(dirname(dir)));
  },
};

export default adapter;
