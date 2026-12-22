import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { $ } from "bun";
import type { Adapter, Transcript } from "./evals/adapter";

/** The artifact under test, which `run_evals.py` reads from its working directory. */
const ARTIFACT = "prompt.txt";
/** The two experiments `run_evals.py` writes, one `<arm>.json` each. */
const ARMS = ["with", "without"];
const REPORTS = "reports";
const PYTHON = ["uv", "run", "--with", "pydantic-evals", "--with", "pydantic-ai", "python"];

// The fields this adapter reads from a serialized pydantic-evals `EvaluationReport`.
interface Named {
  /** `<case> [<k>/<n>]` under `repeat`, the bare case name otherwise. */
  name: string;
  /** The case name under `repeat`, null otherwise. */
  source_case_name?: string | null;
}
interface ReportCase extends Named {
  output: unknown;
  /** The boolean evaluator results. Numeric `scores` and string `labels` carry no pass or fail. */
  assertions: Record<string, { value: boolean; reason?: string | null }>;
  metrics?: Record<string, number>;
  task_duration: number;
  /** Evaluators that raised, which leave no assertion behind. */
  evaluator_failures?: { name: string; error_message: string }[];
}
/** A run whose task raised, which the report lists apart from `cases`. */
interface ReportFailure extends Named {
  error_message: string;
}
interface Report {
  name: string;
  cases: ReportCase[];
  failures?: ReportFailure[];
}

type Run = { ok: true; data: ReportCase } | { ok: false; data: ReportFailure };
interface Cell {
  case: string;
  arm: string;
  runs: Run[];
}

/** The report files a path names: one file, a reports directory, or the run directory above it. */
function reportFiles(path: string): string[] {
  if (path.endsWith(".json")) {
    return [path];
  }
  for (const dir of [path, join(path, REPORTS)]) {
    const found = ARMS.map((arm) => join(dir, `${arm}.json`)).filter((f) => existsSync(f));
    if (found.length > 0) {
      return found;
    }
  }
  throw new Error(`No ${ARMS.map((arm) => `${arm}.json`).join(" or ")} in ${path}`);
}

/** Splits a run's name into its case and its repeat number. */
function repeatOf({ name, source_case_name: source }: Named): { case: string; k: number } {
  if (source == null) {
    return { case: name, k: 1 };
  }
  const k = /\[(\d+)\/\d+\]$/.exec(name)?.[1];
  return { case: source, k: k === undefined ? 1 : Number(k) };
}

/** Every case and arm in a stored result, its runs in repeat order with failed ones in place. */
async function readCells(path: string): Promise<Cell[]> {
  const cells: Cell[] = [];
  for (const file of reportFiles(path)) {
    const report: Report = await Bun.file(file).json();
    if (!ARMS.includes(report.name)) {
      throw new Error(`${file} holds experiment "${report.name}", not ${ARMS.join(" or ")}`);
    }
    const runs: Run[] = [
      ...report.cases.map((data) => ({ ok: true as const, data })),
      ...(report.failures ?? []).map((data) => ({ ok: false as const, data })),
    ];
    const byCase = new Map<string, { k: number; run: Run }[]>();
    for (const run of runs) {
      const { case: name, k } = repeatOf(run.data);
      byCase.set(name, [...(byCase.get(name) ?? []), { k, run }]);
    }
    for (const [name, found] of byCase) {
      const ordered = found.toSorted((a, b) => a.k - b.k).map(({ run }) => run);
      cells.push({ case: name, arm: report.name, runs: ordered });
    }
  }
  return cells;
}

const replyOf = (output: unknown): string =>
  typeof output === "string" ? output : JSON.stringify(output);

/**
 * One run as the loop pools it. A run whose task or evaluator raised says nothing about the
 * prompt, so it gets no score and an error that `runError` in `evals/result.ts` recognizes.
 */
function toRun(run: Run) {
  if (!run.ok) {
    return { score: null, graders: [], error: run.data.error_message };
  }
  const { assertions, evaluator_failures: threw = [], metrics = {} } = run.data;
  const graders = Object.entries(assertions).map(([name, { value, reason }]) => ({
    name,
    passed: value,
    explanation: reason ?? null,
  }));
  const failed = threw.map(({ name, error_message }) => ({
    name,
    passed: false,
    explanation: `grader threw: ${error_message}`,
  }));
  const scored = failed.length === 0 && graders.length > 0;
  return {
    score: scored ? graders.filter((g) => g.passed).length / graders.length : null,
    graders: [...graders, ...failed],
    costUsd: metrics.cost,
    turns: metrics.requests,
  };
}

/**
 * One run's measures. pydantic-evals records the `requests`, `output_tokens`, and `cost` metrics
 * only when the agent is instrumented, so they are absent rather than zero otherwise.
 */
function measure(run: Run) {
  if (!run.ok) {
    return {};
  }
  const { output, metrics = {}, task_duration: seconds } = run.data;
  return {
    words: replyOf(output).split(/\s+/).filter(Boolean).length,
    turns: metrics.requests,
    seconds,
    tokens: metrics.output_tokens,
    cost: metrics.cost,
  };
}

/** Each verdict in a stored result, by run then grader. An evaluator that raised gave none. */
async function verdicts(path: string): Promise<Map<string, Map<string, boolean>>> {
  const out = new Map<string, Map<string, boolean>>();
  for (const { case: name, arm, runs } of await readCells(path)) {
    for (const [i, run] of runs.entries()) {
      const given = run.ok ? Object.entries(run.data.assertions) : [];
      out.set(
        `${name}-${arm}-${i}`,
        new Map(given.map(([grader, { value }]) => [`${name}/${grader}`, value])),
      );
    }
  }
  return out;
}

/** Copies the suite's tracked and unignored files, skipping what is no longer or not a file. */
async function stageSuite(suite: string, into: string): Promise<void> {
  const listed = await $`git -C ${suite} ls-files -z --cached --others --exclude-standard`.text();
  for (const file of new Set(listed.split("\0").filter(Boolean))) {
    const from = join(suite, file);
    if ((await stat(from).catch(() => undefined))?.isFile() !== true) {
      continue;
    }
    const to = join(into, file);
    await mkdir(dirname(to), { recursive: true });
    await copyFile(from, to);
  }
}

const TAGS = `
import json
from cases import dataset
print(json.dumps({c.name: (c.metadata or {}).get("tags", []) for c in dataset.cases}))
`;

// Replays each stored output through the suite's current evaluators as a one-case dataset, so
// pydantic-evals names, groups, and serializes the results itself. Evaluators see the recorded
// metrics, attributes, and duration in place of the replay's. Spans are not stored, so one that
// reads them raises, and lands in evaluator_failures. A case gone from the suite is left alone.
const RESCORE = `
import copy, dataclasses, json, sys
from pathlib import Path

from pydantic import TypeAdapter
from pydantic_evals import Dataset, increment_eval_metric, set_eval_attribute
from pydantic_evals.reporting import EvaluationReport

from cases import dataset

current = {case.name: case for case in dataset.cases}


def replayed(evaluators, duration):
    def pin(evaluator):
        pinned = copy.copy(evaluator)
        evaluate = pinned.evaluate_async
        pinned.evaluate_async = lambda ctx: evaluate(dataclasses.replace(ctx, duration=duration))
        return pinned

    return [pin(evaluator) for evaluator in evaluators]


def rescore(stored):
    case = current.get(stored.get("source_case_name") or stored["name"])
    if case is None:
        return stored

    async def task(_):
        for name, value in stored["metrics"].items():
            increment_eval_metric(name, value)
        for name, value in stored["attributes"].items():
            set_eval_attribute(name, value)
        return stored["output"]

    case = copy.copy(case)
    case.evaluators = replayed(case.evaluators, stored["task_duration"])
    report = Dataset(
        name=dataset.name,
        cases=[case],
        evaluators=replayed(dataset.evaluators, stored["task_duration"]),
    ).evaluate_sync(task, name="rescore", progress=False)
    fresh = TypeAdapter(EvaluationReport).dump_python(report, mode="json")["cases"][0]
    kept = ("assertions", "scores", "labels", "evaluator_failures")
    return {**stored, **{key: fresh[key] for key in kept}}


out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
for path in map(Path, sys.argv[2:]):
    report = json.loads(path.read_text())
    report["cases"] = [rescore(case) for case in report["cases"]]
    (out / path.name).write_text(json.dumps(report, indent=2))
`;

/** The directory that names a stored run: the one above `reports/`. */
function runDir(path: string): string {
  const full = resolve(path);
  const dir = full.endsWith(".json") ? dirname(full) : full;
  return basename(dir) === REPORTS ? dirname(dir) : dir;
}

/**
 * The trivia suite on pydantic-evals. A suite is the directory holding `run_evals.py`, and a
 * stored result is `runs/<run>/reports/`, holding one `EvaluationReport` per arm.
 */
const adapter: Adapter = {
  name: "pydantic-evals",

  // Runs in a copy of the suite, since `run_evals.py` reads the prompt from its working
  // directory and swapping it in place would clobber uncommitted edits.
  async run(suiteArg, { ref, label, remove = [], args }) {
    if (remove.length > 0) {
      throw new Error("--remove applies to plugin suites, and this suite's artifact is one prompt");
    }
    const suite = resolve(suiteArg);
    const stamp = new Date().toISOString().replaceAll(":", "-");
    const suffix = (label ?? ref)?.replaceAll("/", "-");
    const run = suffix === undefined ? stamp : `${stamp}-${suffix}`;
    const out = join(suite, "runs", run, REPORTS);
    const staged = await mkdtemp(join(resolve(tmpdir()), "pydantic-evals-"));
    try {
      await stageSuite(suite, staged);
      if (ref !== undefined) {
        const shown = await $`git -C ${suite} show ${`${ref}:./${ARTIFACT}`}`.quiet().nothrow();
        if (shown.exitCode !== 0) {
          throw new Error(`Cannot read ${ARTIFACT} at ${ref}: ${shown.stderr.toString().trim()}`);
        }
        await Bun.write(join(staged, ARTIFACT), shown.stdout);
      }
      // `--out` goes last so one among the passed arguments can't move the result.
      const proc = Bun.spawn([...PYTHON, "run_evals.py", ...args, "--out", out], {
        cwd: staged,
        stdio: ["inherit", "inherit", "inherit"],
      });
      const code = await proc.exited;
      if (code !== 0) {
        throw new Error(`run_evals.py exited ${code}, any results are in ${out}`);
      }
    } finally {
      await rm(staged, { recursive: true, force: true });
    }
    const missing = ARMS.filter((arm) => !existsSync(join(out, `${arm}.json`)));
    if (missing.length > 0) {
      throw new Error(`run_evals.py wrote no ${missing.join(" or ")} report in ${out}`);
    }
    // pydantic-evals exits clean when tasks raise, even if every one did.
    const runs = (await readCells(out)).flatMap((c) =>
      c.runs.map((r, i) => ({ id: `${c.case}/${c.arm}/${i}`, ...r })),
    );
    const errored = runs.filter((r) => !r.ok || (r.data.evaluator_failures ?? []).length > 0);
    if (errored.length > 0) {
      const summary = `${errored.length} of ${runs.length} runs errored, and comparisons leave them out: ${errored.map((r) => r.id).join(", ")}`;
      if (errored.length === runs.length) {
        throw new Error(`${summary}. Results are in ${out}`);
      }
      console.error(summary);
    }
    return out;
  },

  async read(path) {
    const cells = await readCells(path);
    const cases = new Map<string, Record<string, ReturnType<typeof toRun>[]>>();
    for (const { case: name, arm, runs } of cells) {
      cases.set(name, { ...cases.get(name), [arm]: runs.map(toRun) });
    }
    return {
      result: { cases: [...cases].map(([name, arms]) => ({ name, arms })) },
      measured: new Map(cells.map((c) => [`${c.case}/${c.arm}`, c.runs.map(measure)])),
    };
  },

  // Imports `cases.py` rather than reading a stored report, whose tags may be out of date.
  async tags(suite) {
    const tags: Record<string, string[]> = await $`${PYTHON} -c ${TAGS}`.cwd(resolve(suite)).json();
    return new Map(Object.entries(tags));
  },

  async rescore(suite, path) {
    const files = reportFiles(resolve(path));
    const dir = join(`${runDir(dirname(files[0] ?? path))}-regraded`, REPORTS);
    await $`${PYTHON} -c ${RESCORE} ${dir} ${files}`.cwd(resolve(suite));
    // A single report re-scores to a single report, so the two still compare arm for arm.
    const out = path.endsWith(".json") ? join(dir, basename(path)) : dir;
    const [before, after] = await Promise.all([verdicts(path), verdicts(out)]);
    const flips = [...after].flatMap(([run, now]) => {
      const was = before.get(run) ?? new Map<string, boolean>();
      return [...new Set([...was.keys(), ...now.keys()])]
        .filter((grader) => was.get(grader) !== now.get(grader))
        .map((grader) => ({ grader, run, passed: now.get(grader) }));
    });
    return { path: out, flips };
  },

  // `run_evals.py` gives its agent no tools, so no run makes a call. A report stores only the
  // final output: if the agent gains tools, the task must record its calls as an eval attribute
  // and this must read them, or every run will look like it made none.
  async traces(path) {
    return new Map(
      (await readCells(path)).map((c) => [
        `${c.case}/${c.arm}`,
        c.runs.map(
          (r): Transcript => ({ reply: r.ok ? replyOf(r.data.output) : undefined, calls: [] }),
        ),
      ]),
    );
  },

  label: (path) => basename(runDir(path)),
};
export default adapter;
