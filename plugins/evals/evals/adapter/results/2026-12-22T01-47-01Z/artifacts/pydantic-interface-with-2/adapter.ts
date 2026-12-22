import { cpSync, existsSync, globSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { $ } from "bun";
// Types only: the packages `evals/` imports at runtime do not resolve from this directory.
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";

/** The one artifact under test. Everything else in the suite is harness, cases, or evaluators. */
const ARTIFACT = "prompt.txt";
const ARMS = ["with", "without"];
/** The README's command, so every Python call shares one environment. */
const PYTHON = ["uv", "run", "--with", "pydantic-evals", "--with", "pydantic-ai", "python"];

/** The parts of a pydantic-evals `EvaluationReport`, as `run_evals.py` dumps it, read here. */
interface Verdict<T> {
  value: T;
  reason?: string | null;
}
interface ReportEntry {
  /** `<case> [<i>/<n>]` for a repeated case, whose own name is then in `source_case_name`. */
  name: string;
  source_case_name?: string | null;
}
interface ReportCase extends ReportEntry {
  output: unknown;
  /** Filled from the run's spans, so empty unless logfire is configured. */
  metrics: Record<string, number>;
  assertions: Record<string, Verdict<boolean>>;
  scores: Record<string, Verdict<number>>;
  task_duration: number;
  evaluator_failures?: { name: string; error_message: string }[];
}
/** A run whose task raised, which pydantic-evals lists apart from the cases it graded. */
interface ReportFailure extends ReportEntry {
  error_message: string;
}
interface Report {
  name: string;
  cases: ReportCase[];
  failures?: ReportFailure[];
}

type Entry = { ok: true; run: ReportCase } | { ok: false; run: ReportFailure };
type Run = NonNullable<Loaded["result"]["cases"][number]["arms"][string]>[number];

/** The directory of report files for a run directory, its `reports/`, or a report inside it. */
function reportsDir(path: string): string {
  const dir = path.endsWith(".json") ? dirname(resolve(path)) : resolve(path);
  const nested = join(dir, "reports");
  return existsSync(nested) ? nested : dir;
}

function runName(path: string): string {
  const dir = path.endsWith(".json") ? dirname(resolve(path)) : resolve(path);
  return basename(basename(dir) === "reports" ? dirname(dir) : dir);
}

/** Every experiment's report in a stored run. */
async function readReports(path: string): Promise<Report[]> {
  const dir = reportsDir(path);
  const files = globSync("*.json", { cwd: dir }).toSorted();
  if (files.length === 0) {
    throw new Error(`No pydantic-evals reports (*.json) in ${dir}`);
  }
  return Promise.all(
    files.map(async (file) => {
      const report = await Bun.file(join(dir, file)).json();
      if (typeof report?.name !== "string" || !Array.isArray(report.cases)) {
        throw new Error(`${join(dir, file)} is not a pydantic-evals EvaluationReport`);
      }
      return report as Report;
    }),
  );
}

const caseName = (entry: ReportEntry) => entry.source_case_name ?? entry.name;

function repeatIndex(entry: ReportEntry): number {
  const match = entry.source_case_name == null ? null : / \[(\d+)\/\d+\]$/.exec(entry.name);
  return match === null ? 1 : Number(match[1]);
}

/**
 * A report's runs by case, in repeat order. Failed runs take their own repeat's place, so index
 * `i` names the same run in `read`, `traces`, and `rescore`.
 */
function byCase(report: Report): Map<string, Entry[]> {
  const entries: Entry[] = [
    ...report.cases.map((run) => ({ ok: true, run }) as const),
    ...(report.failures ?? []).map((run) => ({ ok: false, run }) as const),
  ];
  const cases = new Map<string, Entry[]>();
  for (const entry of entries) {
    const name = caseName(entry.run);
    cases.set(name, [...(cases.get(name) ?? []), entry]);
  }
  for (const runs of cases.values()) {
    runs.sort((a, b) => repeatIndex(a.run) - repeatIndex(b.run));
  }
  return cases;
}

const replyOf = (output: unknown) =>
  typeof output === "string" ? output : JSON.stringify(output ?? null);

/**
 * One run, scored as the share of its assertions that passed. Numeric scores have no pass mark, so
 * they are carried as `metrics` rather than graded.
 */
function toRun(entry: Entry): Run {
  if (!entry.ok) {
    return { score: null, graders: [], error: entry.run.error_message };
  }
  const { assertions, evaluator_failures: threw = [], metrics, scores } = entry.run;
  const verdicts = Object.entries(assertions);
  const passed = verdicts.filter(([, v]) => v.value).length;
  return {
    score: verdicts.length === 0 ? null : passed / verdicts.length,
    graders: [
      ...verdicts.map(([name, v]) => ({ name, passed: v.value, explanation: v.reason })),
      // The prefix `runError` in evals/result.ts reads as an errored run, not a failed verdict.
      ...threw.map((f) => ({
        name: f.name,
        passed: false,
        explanation: `grader threw: ${f.error_message}`,
      })),
    ],
    costUsd: metrics.cost,
    turns: metrics.requests,
    metrics: Object.fromEntries(Object.entries(scores).map(([name, s]) => [name, s.value])),
  };
}

function measure(entry: Entry): NonNullable<ReturnType<Loaded["measured"]["get"]>>[number] {
  if (!entry.ok) {
    return {};
  }
  const { metrics, output, task_duration } = entry.run;
  return {
    words: replyOf(output).split(/\s+/).filter(Boolean).length,
    turns: metrics.requests,
    seconds: task_duration,
    tokens: metrics.output_tokens,
    cost: metrics.cost,
  };
}

function toLoaded(reports: Report[]): Loaded {
  const cases = new Map<string, Record<string, Run[]>>();
  const measured: Loaded["measured"] = new Map();
  for (const report of reports) {
    for (const [name, entries] of byCase(report)) {
      cases.set(name, { ...cases.get(name), [report.name]: entries.map(toRun) });
      measured.set(`${name}/${report.name}`, entries.map(measure));
    }
  }
  return { result: { cases: [...cases].map(([name, arms]) => ({ name, arms })) }, measured };
}

/** Each run's verdicts by grader, keyed by case and run id as evals/regrade.ts names them. */
function verdicts(reports: Report[]): Map<string, { case: string; graders: Map<string, boolean> }> {
  return new Map(
    toLoaded(reports).result.cases.flatMap((c) =>
      Object.entries(c.arms).flatMap(([arm, runs]) =>
        runs.map((run, i) => {
          const graders = new Map((run.graders ?? []).map((g) => [g.name, g.passed]));
          return [`${c.name}-${arm}-${i}`, { case: c.name, graders }] as const;
        }),
      ),
    ),
  );
}

function diff(before: Report[], after: Report[]): Flip[] {
  const was = verdicts(before);
  return [...verdicts(after)].flatMap(([run, now]) => {
    const old = was.get(run)?.graders ?? new Map<string, boolean>();
    return [...new Set([...old.keys(), ...now.graders.keys()])]
      .filter((name) => old.get(name) !== now.graders.get(name))
      .map((name) => ({ grader: `${now.case}/${name}`, run, passed: now.graders.get(name) }));
  });
}

/** Runs a script against the suite's `cases.py`. It gets `input` on stdin and returns JSON. */
async function python(suite: string, script: string, input: unknown = null): Promise<unknown> {
  const proc = Bun.spawn([...PYTHON, "-c", PRELUDE + script], {
    cwd: resolve(suite),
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
    throw new Error(`Reading ${join(resolve(suite), "cases.py")} exited ${code}:\n${err.trim()}`);
  }
  return JSON.parse(out);
}

// Anything the suite prints goes to stderr, so stdout holds only the JSON result. An unnamed case
// gets the name pydantic-evals reports it under.
const PRELUDE = `
import json, sys
stdout, sys.stdout = sys.stdout, sys.stderr
from cases import dataset
cases = {case.name or f"Case {i}": case for i, case in enumerate(dataset.cases, 1)}
`;

const TAGS = `
def tags(metadata):
    return (metadata.get("tags") if isinstance(metadata, dict) else None) or []

json.dump({name: list(tags(case.metadata)) for name, case in cases.items()}, stdout)
`;

// Calls the evaluators on the recorded run directly. Replaying outputs through dataset.evaluate
// would grade the replay's duration and metrics in place of the recorded ones.
const RESCORE = `
import asyncio, traceback
from pydantic_evals.evaluators import EvaluationReason, EvaluatorContext

SECTIONS = ("assertions", "scores", "labels")

class SpansNotStored(Exception):
    pass

class RecordedContext(EvaluatorContext):
    @property
    def span_tree(self):
        raise SpansNotStored("a stored report holds no spans")

def section(value):
    if isinstance(value, bool):
        return "assertions"
    return "scores" if isinstance(value, (int, float)) else "labels"

async def rescore(run, case):
    ctx = RecordedContext(
        name=case.name,
        inputs=run["inputs"],
        metadata=case.metadata,
        expected_output=case.expected_output,
        output=run["output"],
        duration=run["task_duration"],
        _span_tree=None,
        attributes=run["attributes"],
        metrics=run["metrics"],
    )
    fresh = {"assertions": {}, "scores": {}, "labels": {}}
    failures = []
    for evaluator in [*case.evaluators, *dataset.evaluators]:
        default = evaluator.get_default_evaluation_name()
        source = evaluator.as_spec().model_dump(mode="json")
        try:
            output = await evaluator.evaluate_async(ctx)
        except SpansNotStored:
            # It can't be graded again from the report, so its recorded verdicts stand.
            for s in SECTIONS:
                kept = {k: v for k, v in run[s].items() if v["source"]["name"] == source["name"]}
                fresh[s].update(kept)
            failures += [
                f for f in run.get("evaluator_failures", [])
                if f["source"]["name"] == source["name"] and f not in failures
            ]
            continue
        except Exception as e:
            failures.append({
                "name": default,
                "error_message": f"{type(e).__name__}: {e}",
                "error_stacktrace": traceback.format_exc(),
                "source": source,
            })
            continue
        for name, result in (output if isinstance(output, dict) else {default: output}).items():
            reason = None
            if isinstance(result, EvaluationReason):
                result, reason = result.value, result.reason
            # Two evaluators sharing a name are reported as "name" and "name_2".
            key, n = name, 2
            while any(key in fresh[s] for s in SECTIONS):
                key, n = f"{name}_{n}", n + 1
            fresh[section(result)][key] = {
                "name": key,
                "value": result,
                "reason": reason,
                "source": source,
                "evaluator_version": getattr(evaluator, "evaluator_version", None),
            }
    return {**run, **fresh, "evaluator_failures": failures}

async def main(reports):
    for report in reports:
        # A case the suite no longer holds keeps its recorded verdicts.
        report["cases"] = [
            await rescore(run, cases[name]) if name in cases else run
            for run in report["cases"]
            for name in [run.get("source_case_name") or run["name"]]
        ]
        # These summarize the recorded verdicts.
        report["analyses"], report["report_evaluator_failures"] = [], []
    return reports

json.dump(asyncio.run(main(json.load(sys.stdin))), stdout)
`;

/** Copies the suite out of the working tree, with the artifact as it stood at a git ref. */
async function stageAt(suite: string, ref: string, into: string): Promise<void> {
  const artifact = await $`git show ${`${ref}:./${ARTIFACT}`}`.cwd(suite).quiet().nothrow();
  if (artifact.exitCode !== 0) {
    throw new Error(`No ${ARTIFACT} at ${ref}: ${artifact.stderr.toString().trim()}`);
  }
  const listed = await $`git ls-files -coz --exclude-standard`.cwd(suite).quiet().text();
  for (const file of new Set(listed.split("\0").filter(Boolean))) {
    // A tracked file deleted from the working tree is still listed.
    if (existsSync(join(suite, file))) {
      cpSync(join(suite, file), join(into, file), { recursive: true });
    }
  }
  await Bun.write(join(into, ARTIFACT), new Uint8Array(artifact.stdout));
}

/**
 * The trivia suite: a stored result is a run directory, `runs/<run>/`, whose `reports/` holds one
 * `EvaluationReport` per arm. A suite is the directory holding `cases.py` and `run_evals.py`.
 */
const adapter: Adapter = {
  name: "pydantic-evals",

  async run(suiteArg, { ref, label, remove = [], args }) {
    if (remove.length > 0) {
      throw new Error(
        `Cannot remove ${remove.join(", ")}: this suite's only artifact is ${ARTIFACT}, and the without arm already runs with no prompt`,
      );
    }
    // argparse also takes a unique prefix, such as `--ou`.
    if (args.some((arg) => /^--o(ut?)?(=|$)/.test(arg))) {
      throw new Error("--out is the adapter's to set: it stores each run under <suite>/runs/");
    }
    const suite = resolve(suiteArg);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const suffix = (label ?? ref)?.replaceAll("/", "-");
    const run = join(suite, "runs", suffix === undefined ? stamp : `${stamp}-${suffix}`);
    const out = join(run, "reports");

    const staged = ref === undefined ? undefined : mkdtempSync(join(tmpdir(), "hill-climb-"));
    try {
      if (ref !== undefined && staged !== undefined) {
        await stageAt(suite, ref, staged);
      }
      mkdirSync(out, { recursive: true });
      const proc = Bun.spawn([...PYTHON, "run_evals.py", "--out", out, ...args], {
        cwd: staged ?? suite,
        stdio: ["inherit", "inherit", "inherit"],
      });
      const code = await proc.exited;
      if (code !== 0) {
        throw new Error(`run_evals.py exited ${code}, any reports are in ${out}`);
      }
    } finally {
      if (staged !== undefined) {
        rmSync(staged, { recursive: true, force: true });
      }
    }

    const missing = ARMS.filter((arm) => !existsSync(join(out, `${arm}.json`)));
    if (missing.length > 0) {
      throw new Error(`run_evals.py wrote no ${missing.join(" or ")} report to ${out}`);
    }
    // The harness exits clean when a task raises, as every one does without an API key.
    const reports = await readReports(run);
    const failed = reports.flatMap((r) =>
      (r.failures ?? []).map((f) => `  ${r.name}: ${f.name}: ${f.error_message}`),
    );
    if (failed.length > 0) {
      const message = `${failed.length} runs errored in ${run}, and comparisons leave them out:\n${failed.join("\n")}`;
      if (reports.every((r) => r.cases.length === 0)) {
        throw new Error(message);
      }
      console.error(message);
    }
    return run;
  },

  async read(path) {
    return toLoaded(await readReports(path));
  },

  async tags(suite) {
    return new Map(Object.entries((await python(suite, TAGS)) as Record<string, string[]>));
  },

  async rescore(suite, path) {
    const before = await readReports(path);
    const after = (await python(suite, RESCORE, before)) as Report[];
    const run = join(resolve(suite), "runs", `${runName(path)}-regraded`);
    const out = join(run, "reports");
    rmSync(out, { recursive: true, force: true });
    await Promise.all(
      after.map((r) => Bun.write(join(out, `${r.name}.json`), JSON.stringify(r, null, 2))),
    );
    return { path: run, flips: diff(before, after) };
  },

  // A report records no tool calls. This suite's agent has no tools, so none are missing.
  async traces(path) {
    const cells = new Map<string, Transcript[]>();
    for (const report of await readReports(path)) {
      for (const [name, entries] of byCase(report)) {
        cells.set(
          `${name}/${report.name}`,
          entries.map((e) => (e.ok ? { reply: replyOf(e.run.output), calls: [] } : { calls: [] })),
        );
      }
    }
    return cells;
  },

  label: runName,
};

export default adapter;
