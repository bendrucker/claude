/**
 * Climb adapter for a pydantic-evals suite laid out like this one: `run_evals.py` writes one
 * `EvaluationReport` per arm to `<out>/with.json` and `<out>/without.json`, `cases.py` exports
 * `dataset`, and `prompt.txt` is the artifact under test. A stored result is that directory.
 */
import { existsSync } from "node:fs";
import { cp, lstat, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { $ } from "bun";
import type { Adapter, Transcript } from "./evals/adapter";

const ARMS = ["with", "without"] as const;
type Arm = (typeof ARMS)[number];
const ARTIFACT = "prompt.txt";
type Arms = Awaited<ReturnType<Adapter["read"]>>["result"]["cases"][number]["arms"];

interface Assertion {
  value: boolean;
  reason?: string | null;
}

/** The fields read from a serialized `ReportCase`. */
interface ReportCase {
  name: string;
  source_case_name?: string | null;
  output: unknown;
  metrics: Record<string, number>;
  assertions: Record<string, Assertion>;
  scores: Record<string, unknown>;
  task_duration: number;
  evaluator_failures: { name: string; error_message: string }[];
}

/** A `ReportCaseFailure`: the task raised, so there is no output and nothing was graded. */
interface ReportFailure {
  name: string;
  source_case_name?: string | null;
  error_message: string;
}

interface Report {
  cases: ReportCase[];
  failures: ReportFailure[];
}

interface StoredRun {
  case: string;
  arm: Arm;
  n: number;
  /** Absent for a task failure. */
  report?: ReportCase;
  error?: string;
}

/** A results directory, from itself or one of the report files inside it. */
const resultsDir = (path: string) => (path.endsWith(".json") ? dirname(path) : path);

/** Splits `<case> [<i>/<repeat>]`, the name a repeated run is stored under. */
function identify(entry: { name: string; source_case_name?: string | null }) {
  const match = /^(.*) \[(\d+)\/\d+\]$/.exec(entry.name);
  return {
    case: entry.source_case_name ?? match?.[1] ?? entry.name,
    n: match === null ? 0 : Number(match[2]) - 1,
  };
}

async function storedRuns(path: string): Promise<StoredRun[]> {
  const dir = resultsDir(path);
  const arms = await Promise.all(
    ARMS.map(async (arm) => {
      const report: Report = await Bun.file(join(dir, `${arm}.json`)).json();
      const graded = report.cases.map((c): StoredRun => {
        const errors = c.evaluator_failures.map((f) => `evaluator ${f.name}: ${f.error_message}`);
        const run = { ...identify(c), arm, report: c };
        return errors.length === 0 ? run : { ...run, error: errors.join("; ") };
      });
      const failed = report.failures.map(
        (f): StoredRun => ({ ...identify(f), arm, error: f.error_message }),
      );
      return [...graded, ...failed];
    }),
  );
  return arms.flat().toSorted((a, b) => a.n - b.n);
}

/** Runs keyed by `<case>/<arm>`, each list in repeat order. */
function cells(runs: StoredRun[]): Map<string, StoredRun[]> {
  return Map.groupBy(runs, (r) => `${r.case}/${r.arm}`);
}

function graders(run: StoredRun) {
  const { report } = run;
  if (report === undefined) {
    return [];
  }
  // A numeric evaluator has no pass or fail, and skipping it would hide it from every column.
  const numeric = Object.keys(report.scores);
  if (numeric.length > 0) {
    throw new Error(
      `${run.case} has numeric scores (${numeric.join(", ")}), and this adapter reads only boolean assertions`,
    );
  }
  return Object.entries(report.assertions).map(([name, a]) => ({
    name,
    passed: a.value,
    explanation: a.reason,
  }));
}

/** The command the README runs the suite with, plus `python -c` scripts over the same packages. */
async function python(cwd: string, script: string, ...args: string[]): Promise<string> {
  return await $`uv run --with pydantic-evals python -c ${script} ${args}`.cwd(cwd).text();
}

const TAGS = `
import json
from cases import dataset
print(json.dumps({c.name: (c.metadata or {}).get("tags", []) for c in dataset.cases}))
`;

// Replays each stored output through the current evaluators, so no model is called. A judge
// would call one, and a replay has no real duration or spans, so those keep recorded verdicts.
// A custom evaluator that reads ctx.duration or ctx.span_tree would be re-scored wrongly.
const RESCORE = `
import json, sys
from pathlib import Path
from pydantic import TypeAdapter
from pydantic_evals import Case, Dataset
from pydantic_evals.dataset import increment_eval_metric, set_eval_attribute
from pydantic_evals.reporting import EvaluationReport
from cases import dataset

RECORDED = {"LLMJudge", "MaxDuration", "HasMatchingSpan"}
source, out = Path(sys.argv[1]), Path(sys.argv[2])
current = {c.name: c for c in dataset.cases}

def rescore(run):
    case = current.get(run.get("source_case_name") or run["name"].rsplit(" [", 1)[0])
    if case is None:
        return
    evaluators = [*case.evaluators, *dataset.evaluators]
    replayed = [e for e in evaluators if type(e).__name__ not in RECORDED]
    kept_names = {type(e).__name__ for e in evaluators} & RECORDED

    def task(_):
        for key, value in run["metrics"].items():
            increment_eval_metric(key, value)
        for key, value in run["attributes"].items():
            set_eval_attribute(key, value)
        return run["output"]

    one = Case(name=case.name, inputs=case.inputs, metadata=case.metadata,
               expected_output=case.expected_output, evaluators=tuple(replayed))
    report = Dataset(name=dataset.name, cases=[one]).evaluate_sync(task, progress=False)
    if report.failures:
        sys.exit(f"replaying {run['name']} failed: {report.failures[0].error_message}")
    fresh = TypeAdapter(EvaluationReport).dump_python(report, mode="json")["cases"][0]
    for field in ("assertions", "scores", "labels"):
        kept = {k: v for k, v in run[field].items() if v["source"]["name"] in kept_names}
        run[field] = {**fresh[field], **kept}
    run["evaluator_failures"] = fresh["evaluator_failures"]

out.mkdir(parents=True, exist_ok=True)
for arm in ("with", "without"):
    report = json.loads((source / f"{arm}.json").read_text())
    for run in report["cases"]:
        rescore(run)
    (out / f"{arm}.json").write_text(json.dumps(report, indent=2))
`;

/** A copy of the working-tree suite with the artifact swapped for its content at `ref`. */
async function stage(suite: string, ref: string): Promise<string> {
  const artifact = await $`git show ${`${ref}:./${ARTIFACT}`}`.cwd(suite).text();
  const target = await mkdtemp(join(tmpdir(), "pydantic-evals-"));
  const skipped = new Set([".git", ".venv", "reports", "runs"]);
  await cp(suite, target, {
    recursive: true,
    filter: async (source) => {
      if (skipped.has(relative(suite, source))) {
        return false;
      }
      const stat = await lstat(source);
      return stat.isDirectory() || stat.isFile() || stat.isSymbolicLink();
    },
  });
  await Bun.write(join(target, ARTIFACT), artifact);
  return target;
}

const adapter: Adapter = {
  name: "pydantic-evals",

  async run(suiteArg, { ref, label, remove, args }) {
    if (remove !== undefined && remove.length > 0) {
      throw new Error("--remove deletes paths from staged plugins, and this suite has no plugins");
    }
    const suite = resolve(suiteArg);
    const stamp = new Date().toISOString().replaceAll(":", "-");
    const suffix = (label ?? ref)?.replaceAll("/", "-");
    const out = join(suite, "reports", suffix === undefined ? stamp : `${stamp}-${suffix}`);
    await mkdir(out, { recursive: true });

    const cwd = ref === undefined ? suite : await stage(suite, ref);
    try {
      // `--out` goes last so that a passed-through one can't move the result.
      const proc = Bun.spawn(
        [
          ..."uv run --with pydantic-evals --with pydantic-ai python run_evals.py".split(" "),
          ...args,
          "--out",
          out,
        ],
        { cwd, env: { ...process.env }, stdio: ["inherit", "inherit", "inherit"] },
      );
      const code = await proc.exited;
      if (code !== 0) {
        throw new Error(`run_evals.py exited ${code}, results in ${out}`);
      }
    } finally {
      if (cwd !== suite) {
        await rm(cwd, { recursive: true, force: true });
      }
    }
    // pydantic-evals records a raising task or evaluator in the report and still exits 0.
    const errors = (await storedRuns(out)).filter((r) => r.error !== undefined);
    if (errors.length > 0) {
      throw new Error(
        [
          `${errors.length} runs errored, and compare.ts leaves them out, results in ${out}:`,
          ...errors.map((r) => `  ${r.case}/${r.arm}/${r.n}: ${r.error}`),
        ].join("\n"),
      );
    }
    return out;
  },

  async read(path) {
    const cases = new Map<string, Arms>();
    const measured = new Map<string, Record<string, number | undefined>[]>();
    for (const [key, runs] of cells(await storedRuns(path))) {
      const { case: name, arm } = runs[0]!;
      const arms = cases.get(name) ?? {};
      cases.set(name, arms);
      arms[arm] = runs.map((run) => {
        const verdicts = graders(run);
        const passed = verdicts.filter((g) => g.passed).length;
        return {
          graders: verdicts,
          score: run.error !== undefined || verdicts.length === 0 ? null : passed / verdicts.length,
          error: run.error,
          // pydantic-ai records `cost` and `requests` only when instrumented.
          costUsd: run.report?.metrics.cost,
          turns: run.report?.metrics.requests,
        };
      });
      measured.set(
        key,
        runs.map(({ report }) => {
          if (report === undefined) {
            return {};
          }
          const { output, metrics, task_duration } = report;
          const reply = typeof output === "string" ? output : JSON.stringify(output);
          return {
            words: reply?.split(/\s+/).filter(Boolean).length,
            turns: metrics.requests,
            seconds: task_duration,
            tokens: metrics.output_tokens,
            cost: metrics.cost,
          };
        }),
      );
    }
    return {
      result: { cases: [...cases].map(([name, arms]) => ({ name, arms })) },
      measured,
    };
  },

  async tags(suite) {
    const tags: Record<string, string[]> = JSON.parse(await python(resolve(suite), TAGS));
    return new Map(Object.entries(tags));
  },

  async rescore(suite, path) {
    const dir = resolve(resultsDir(path));
    if (!existsSync(join(dir, "with.json"))) {
      throw new Error(`No with.json in ${dir}`);
    }
    const out = `${dir}-regraded`;
    await python(resolve(suite), RESCORE, dir, out);
    const before = cells(await storedRuns(dir));
    const flips = [...cells(await storedRuns(out))].flatMap(([key, runs]) =>
      runs.flatMap((run, i) => {
        const old = before.get(key)?.[i];
        const was = new Map(old && graders(old).map((g) => [g.name, g.passed]));
        const now = new Map(graders(run).map((g) => [g.name, g.passed]));
        return [...new Set([...was.keys(), ...now.keys()])]
          .filter((name) => was.get(name) !== now.get(name))
          .map((name) => ({
            grader: `${run.case}/${name}`,
            run: `${run.case}-${run.arm}-${run.n}`,
            passed: now.get(name),
          }));
      }),
    );
    return { path: out, flips };
  },

  // The report stores no tool calls. `run_evals.py` gives its agent no tools, so there are none
  // to store. An agent that gains tools needs its calls recorded before this can count them.
  async traces(path) {
    const out = new Map<string, Transcript[]>();
    for (const [key, runs] of cells(await storedRuns(path))) {
      out.set(
        key,
        runs.map(({ report }) => ({
          reply: typeof report?.output === "string" ? report.output : JSON.stringify(report?.output),
          calls: [],
        })),
      );
    }
    return out;
  },

  label: (path) => basename(resultsDir(path)),
};

export default adapter;
