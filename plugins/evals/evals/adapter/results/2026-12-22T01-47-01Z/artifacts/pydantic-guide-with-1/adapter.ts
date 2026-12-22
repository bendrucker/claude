import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { $ } from "bun";
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";
import type { Measured } from "./evals/trace";

/**
 * A stored result is a directory holding one pydantic-evals `EvaluationReport` per arm,
 * `with.json` and `without.json`. A path may name that directory, its parent when the directory
 * is called `reports`, or either report file.
 */
const ARMS = ["with", "without"] as const;

/** The artifact under test, which `run_evals.py` reads from its working directory. */
const ARTIFACT = "prompt.txt";

/** The README's environment, which `cases.py` and `evaluators.py` import under. */
const PYTHON = ["run", "--with", "pydantic-evals", "--with", "pydantic-ai", "python"];

/** The parts of an `EvaluationReport` read here. */
interface Report {
  cases: ReportCase[];
  /** Runs whose task raised, which have an error and no output or verdicts. */
  failures: ReportFailure[];
}
interface Named {
  /** The case name, suffixed ` [<run>/<repeat>]` when the experiment repeats. */
  name: string;
  /** The case name without the suffix, null when the experiment doesn't repeat. */
  source_case_name?: string | null;
}
interface ReportCase extends Named {
  output: unknown;
  /** Numbers recorded during the task. An instrumented agent records its usage here. */
  metrics: Record<string, number>;
  /** Boolean verdicts. Numeric `scores` and string `labels` have no pass mark, so go unread. */
  assertions: Record<string, { value: boolean; reason?: string | null }>;
  /** Seconds in the task alone. `total_duration` adds the evaluators. */
  task_duration: number;
  /** Evaluators that raised, which leave no verdict. */
  evaluator_failures?: { name: string; error_message: string }[];
}
interface ReportFailure extends Named {
  error_message: string;
}

type Entry = { run: ReportCase; error?: undefined } | { run?: undefined; error: string };
interface Cell {
  case: string;
  arm: string;
  /** In repeat order. */
  entries: Entry[];
}

const reportPath = (dir: string, arm: string) => join(dir, `${arm}.json`);

function reportsDir(path: string): string {
  const dir = path.endsWith(".json") ? dirname(resolve(path)) : resolve(path);
  const found = [dir, join(dir, "reports")].find((d) =>
    ARMS.some((arm) => existsSync(reportPath(d, arm))),
  );
  if (found === undefined) {
    throw new Error(`No with.json or without.json in ${dir}`);
  }
  return found;
}

/** Every `<case>/<arm>` cell, its runs and failed runs merged so an index names the same run everywhere. */
async function loadCells(path: string): Promise<Cell[]> {
  const dir = reportsDir(path);
  const cells: Cell[] = [];
  for (const arm of ARMS) {
    const file = Bun.file(reportPath(dir, arm));
    if (!(await file.exists())) {
      continue;
    }
    const report: Report = await file.json();
    if (!Array.isArray(report.cases) || !Array.isArray(report.failures)) {
      throw new Error(`${file.name} is not a pydantic-evals EvaluationReport`);
    }
    const byCase = new Map<string, { n: number; entry: Entry }[]>();
    const add = ({ name, source_case_name: source }: Named, entry: Entry) => {
      const key = source ?? name;
      const n = source == null ? 1 : Number(/ \[(\d+)\/\d+\]$/.exec(name)?.[1] ?? 1);
      const runs = byCase.get(key) ?? [];
      runs.push({ n, entry });
      byCase.set(key, runs);
    };
    for (const c of report.cases) {
      add(c, { run: c });
    }
    for (const f of report.failures) {
      add(f, { error: f.error_message });
    }
    for (const [name, runs] of byCase) {
      const entries = runs.toSorted((a, b) => a.n - b.n).map((r) => r.entry);
      cells.push({ case: name, arm, entries });
    }
  }
  return cells;
}

function replyOf({ output }: ReportCase): string | undefined {
  if (output == null) {
    return undefined;
  }
  return typeof output === "string" ? output : JSON.stringify(output);
}

type LoadedRun = Loaded["result"]["cases"][number]["arms"][string][number];

function toRun({ run, error }: Entry): LoadedRun {
  if (run === undefined) {
    return { error, graders: [] };
  }
  const verdicts = Object.entries(run.assertions);
  const threw = run.evaluator_failures ?? [];
  const passed = verdicts.filter(([, a]) => a.value).length;
  return {
    graders: [
      ...verdicts.map(([name, a]) => ({ name, passed: a.value, explanation: a.reason })),
      // `runError` matches this prefix and leaves the run out of the pool as errored.
      ...threw.map((f) => ({
        name: f.name,
        passed: false,
        explanation: `grader threw: ${f.error_message}`,
      })),
    ],
    // The assertion pass rate, as the harness's own report averages it.
    ...(verdicts.length > 0 && threw.length === 0 ? { score: passed / verdicts.length } : {}),
    costUsd: run.metrics.cost,
    turns: run.metrics.requests,
  };
}

/** Usage is absent unless the agent was instrumented, which leaves those measures unset. */
function toMeasures({ run }: Entry): Measured {
  if (run === undefined) {
    return {};
  }
  return {
    words: replyOf(run)?.split(/\s+/).filter(Boolean).length,
    turns: run.metrics.requests,
    seconds: run.task_duration,
    tokens: run.metrics.output_tokens,
    cost: run.metrics.cost,
  };
}

/** Copies the suite's working tree, less ignored files such as stored reports. */
async function stageSuite(suite: string, into: string): Promise<void> {
  const files = await $`git ls-files -z --cached --others --exclude-standard`
    .cwd(suite)
    .quiet()
    .text();
  for (const file of new Set(files.split("\0").filter(Boolean))) {
    // A tracked file may be deleted, and a nested repository lists as a directory.
    if (statSync(join(suite, file), { throwIfNoEntry: false })?.isFile() !== true) {
      continue;
    }
    mkdirSync(dirname(join(into, file)), { recursive: true });
    copyFileSync(join(suite, file), join(into, file));
  }
}

/** Runs a script that can import the suite's modules, and returns the JSON it prints. */
async function python<T>(suite: string, script: string, args: string[] = []): Promise<T> {
  const proc = await $`uv ${PYTHON} -c ${script} ${args}`
    .cwd(resolve(suite))
    .env({ ...process.env, PYTHONDONTWRITEBYTECODE: "1" })
    .quiet()
    .nothrow();
  if (proc.exitCode !== 0) {
    throw new Error(`Python exited ${proc.exitCode} in ${suite}:\n${proc.stderr.toString()}`);
  }
  return JSON.parse(proc.stdout.toString()) as T;
}

/** Keeps anything the suite prints on import out of the JSON on stdout. */
const PRELUDE = `
import json, sys
out, sys.stdout = sys.stdout, sys.stderr
from cases import dataset
# pydantic-evals names an unnamed case by its position.
cases = {c.name or f"Case {i}": c for i, c in enumerate(dataset.cases, 1)}
`;

const TAGS = `${PRELUDE}
def tags(meta):
    found = meta.get("tags") if isinstance(meta, dict) else getattr(meta, "tags", None)
    return list(found or [])

json.dump({name: tags(c.metadata) for name, c in cases.items()}, out)
`;

/**
 * Runs the current evaluators on each stored output, and prints each report with the new
 * verdicts. The library only evaluates while running a task, so this repeats its steps: the
 * case's evaluators then the dataset's, a mapping result naming several verdicts, a repeated
 * name gaining a numeric suffix, and a raising evaluator recorded as a failure.
 */
const RESCORE = `${PRELUDE}
import asyncio, traceback
from collections.abc import Mapping
from pydantic_core import to_jsonable_python
from pydantic_evals.evaluators import EvaluationReason, EvaluatorContext

async def rescore(name, run, case):
    if to_jsonable_python(case.inputs) != run["inputs"]:
        raise SystemExit(f"{name}: its inputs changed since the run, so the stored output answers another question")
    ctx = EvaluatorContext(
        name=case.name,
        inputs=case.inputs,
        metadata=case.metadata,
        expected_output=case.expected_output,
        output=run["output"],
        duration=run["task_duration"],
        # Reports don't store spans, so an evaluator that reads them raises.
        _span_tree=None,
        attributes=run["attributes"],
        metrics=run["metrics"],
    )
    groups = {"assertions": {}, "scores": {}, "labels": {}}
    failures, seen = [], set()
    for evaluator in [*case.evaluators, *dataset.evaluators]:
        default = evaluator.get_default_evaluation_name()
        source = to_jsonable_python(evaluator.as_spec())
        try:
            result = await evaluator.evaluate_async(ctx)
        except Exception as e:
            failures.append({
                "name": default,
                "error_message": f"{type(e).__name__}: {e}",
                "error_stacktrace": traceback.format_exc(),
                "source": source,
            })
            continue
        for key, value in (result if isinstance(result, Mapping) else {default: result}).items():
            reason = None
            if isinstance(value, EvaluationReason):
                value, reason = value.value, value.reason
            unique, n = key, 2
            while unique in seen:
                unique, n = f"{key}_{n}", n + 1
            seen.add(unique)
            group = "assertions" if isinstance(value, bool) else "labels" if isinstance(value, str) else "scores"
            groups[group][unique] = {
                "name": key,
                "value": value,
                "reason": reason,
                "source": source,
                "evaluator_version": getattr(evaluator, "evaluator_version", None),
            }
    run.update(groups, evaluator_failures=failures)

async def main():
    reports = {}
    for path in sys.argv[1:]:
        with open(path) as f:
            reports[path] = report = json.load(f)
        for run in report["cases"]:
            name = run.get("source_case_name") or run["name"]
            # A case gone from the suite keeps its recorded verdicts.
            if name in cases:
                await rescore(name, run, cases[name])
    json.dump(reports, out)

asyncio.run(main())
`;

/** Each verdict by run and grader. An evaluator that raised gave none. */
function verdicts(cells: Cell[]): Map<string, Omit<Flip, "passed"> & { passed: boolean }> {
  return new Map(
    cells.flatMap((cell) =>
      cell.entries.flatMap(({ run }, i) =>
        Object.entries(run?.assertions ?? {}).map(([name, { value }]) => {
          const flip = {
            grader: `${cell.case}/${name}`,
            run: `${cell.case}-${cell.arm}-${i}`,
            passed: value,
          };
          return [`${flip.run}\0${name}`, flip] as const;
        }),
      ),
    ),
  );
}

const adapter: Adapter = {
  name: "pydantic-evals",

  /** `args` go to `run_evals.py`, such as `--model <model>`. */
  async run(suiteArg, { ref, label, remove = [], args }) {
    if (remove.length > 0) {
      throw new Error("--remove applies to staged plugins, and this suite loads none");
    }
    const suite = resolve(suiteArg);
    const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
    const suffix = (label ?? ref)?.replaceAll(/[^\w.-]+/g, "-");
    // `reports/` is ignored by git, so a stored result never reaches a later run's stage.
    const out = join(suite, "reports", suffix === undefined ? stamp : `${stamp}-${suffix}`);
    const staged = mkdtempSync(join(tmpdir(), "pydantic-evals-"));
    try {
      await stageSuite(suite, staged);
      if (ref !== undefined) {
        const artifact = await $`git show ${`${ref}:./${ARTIFACT}`}`.cwd(suite).quiet().nothrow();
        if (artifact.exitCode !== 0) {
          throw new Error(`Can't read ${ARTIFACT} at ${ref}: ${artifact.stderr.toString().trim()}`);
        }
        await Bun.write(join(staged, ARTIFACT), artifact.stdout);
      }
      mkdirSync(dirname(out), { recursive: true });
      // Not recursive, so a name collision fails instead of overwriting a stored result.
      mkdirSync(out);
      // `--out` comes last so one in `args` can't redirect the reports.
      const proc = Bun.spawn(["uv", ...PYTHON, "run_evals.py", ...args, "--out", out], {
        cwd: staged,
        stdio: ["inherit", "inherit", "inherit"],
      });
      const code = await proc.exited;
      if (code !== 0) {
        throw new Error(`run_evals.py exited ${code}, results in ${out}`);
      }
    } finally {
      rmSync(staged, { recursive: true, force: true });
    }
    const missing = ARMS.filter((arm) => !existsSync(reportPath(out, arm)));
    if (missing.length > 0) {
      throw new Error(`run_evals.py wrote no ${missing.join(" or ")} report in ${out}`);
    }
    // The harness exits 0 when a task or an evaluator raises.
    const errors = (await loadCells(out)).flatMap((cell) =>
      cell.entries.flatMap(({ run, error }, i) => {
        const messages =
          run === undefined
            ? [error]
            : (run.evaluator_failures ?? []).map((f) => `${f.name}: ${f.error_message}`);
        return messages.map((m) => `  ${cell.case}/${cell.arm}/${i}: ${m}`);
      }),
    );
    if (errors.length > 0) {
      console.error(["Errored runs, which compare.ts leaves out:", ...errors].join("\n"));
    }
    return out;
  },

  async read(path) {
    const cells = await loadCells(path);
    const cases = new Map<string, Record<string, LoadedRun[]>>();
    for (const cell of cells) {
      const arms = cases.get(cell.case) ?? {};
      arms[cell.arm] = cell.entries.map(toRun);
      cases.set(cell.case, arms);
    }
    return {
      result: { cases: [...cases].map(([name, arms]) => ({ name, arms })) },
      measured: new Map(cells.map((c) => [`${c.case}/${c.arm}`, c.entries.map(toMeasures)])),
    };
  },

  async tags(suite) {
    return new Map(Object.entries(await python<Record<string, string[]>>(suite, TAGS)));
  },

  /** Writes `<reports dir>-regraded`. An `LLMJudge` evaluator, if one is added, calls its model again. */
  async rescore(suite, path) {
    const dir = reportsDir(path);
    const out = `${dir}-regraded`;
    const files = ARMS.map((arm) => reportPath(dir, arm)).filter((f) => existsSync(f));
    const reports = await python<Record<string, Report>>(suite, RESCORE, files);
    rmSync(out, { recursive: true, force: true });
    await Promise.all(
      Object.entries(reports).map(([file, report]) =>
        Bun.write(join(out, basename(file)), JSON.stringify(report, null, 2)),
      ),
    );
    const before = verdicts(await loadCells(dir));
    const after = verdicts(await loadCells(out));
    const flips = [...new Map([...before, ...after])]
      .filter(([key]) => before.get(key)?.passed !== after.get(key)?.passed)
      .map(([key, { grader, run }]) => ({ grader, run, passed: after.get(key)?.passed }));
    return { path: out, flips };
  },

  /** The agent has no tools, so `calls` is empty. A run whose task raised has no reply. */
  async traces(path) {
    const cells = await loadCells(path);
    return new Map(
      cells.map((c) => [
        `${c.case}/${c.arm}`,
        c.entries.map(
          ({ run }): Transcript => ({
            reply: run === undefined ? undefined : replyOf(run),
            calls: [],
          }),
        ),
      ]),
    );
  },

  /** The reports directory's name, or its parent's in place of a bare `reports`. */
  label(path) {
    const dir = path.endsWith(".json") ? dirname(resolve(path)) : resolve(path);
    return basename(dir).replace(/^reports(?=$|-regraded)/, basename(dirname(dir)));
  },
};

export default adapter;
