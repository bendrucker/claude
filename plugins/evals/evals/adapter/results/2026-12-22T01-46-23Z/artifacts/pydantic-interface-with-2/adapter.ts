// Climb adapter for this repo's pydantic-evals suite. A suite is the directory holding
// `cases.py`, `run_evals.py`, and `prompt.txt`. A stored run is `<run>/reports/{with,without}.json`,
// and any of `<run>`, `<run>/reports`, or one of those JSON files names it.
//
// Only types are imported from `./evals`, so this module loads on Bun and Node built-ins alone.
import { existsSync, statSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";
import type { Measured } from "./evals/trace";

const ARMS = ["with", "without"] as const;
/** The artifact under test, relative to the suite. */
const ARTIFACT = "prompt.txt";

interface Verdict {
  value: boolean;
  reason: string | null;
}

/** A `ReportCase`, as `run_evals.py` serializes it. */
interface Row {
  name: string;
  source_case_name?: string | null;
  output: unknown;
  metrics: Record<string, number>;
  assertions: Record<string, Verdict>;
  scores: Record<string, unknown>;
  labels: Record<string, unknown>;
  task_duration: number;
  evaluator_failures?: { name: string; error_message: string }[];
}

/** A `ReportCaseFailure`: the task raised, so there is no output to grade. */
interface Failure {
  name: string;
  source_case_name?: string | null;
  error_message: string;
}

interface Report {
  cases: Row[];
  failures?: Failure[];
}

type Entry = { row: Row; failure?: undefined } | { row?: undefined; failure: Failure };

type Run = Loaded["result"]["cases"][number]["arms"][string][number];

function reportsDir(path: string): string {
  const full = resolve(path);
  if (full.endsWith(".json")) {
    return dirname(full);
  }
  const nested = join(full, "reports");
  return existsSync(nested) ? nested : full;
}

function runName(path: string): string {
  const reports = reportsDir(path);
  return basename(basename(reports) === "reports" ? dirname(reports) : reports);
}

/** Each `<case>` and arm's runs, ordered by the repeat number in pydantic-evals' `name [n/N]`. */
async function load(path: string): Promise<Map<string, Map<string, Entry[]>>> {
  const dir = reportsDir(path);
  const cases = new Map<string, Map<string, { n: number; entry: Entry }[]>>();
  let found = 0;
  for (const arm of ARMS) {
    const file = Bun.file(join(dir, `${arm}.json`));
    if (!(await file.exists())) {
      continue;
    }
    found += 1;
    const report = (await file.json()) as Report;
    const entries: Entry[] = [
      ...report.cases.map((row) => ({ row })),
      ...(report.failures ?? []).map((failure) => ({ failure })),
    ];
    for (const entry of entries) {
      const { name, source_case_name } = entry.row ?? entry.failure;
      const key = source_case_name ?? name;
      const n = Number(/ \[(\d+)\/\d+\]$/.exec(name)?.[1] ?? 1);
      const arms = cases.get(key) ?? new Map<string, { n: number; entry: Entry }[]>();
      arms.set(arm, [...(arms.get(arm) ?? []), { n, entry }]);
      cases.set(key, arms);
    }
  }
  if (found === 0) {
    throw new Error(`No with.json or without.json in ${dir}`);
  }
  return new Map(
    [...cases].map(([name, arms]) => [
      name,
      new Map(
        [...arms].map(([arm, list]) => [
          arm,
          list.toSorted((a, b) => a.n - b.n).map((r) => r.entry),
        ]),
      ),
    ]),
  );
}

const text = (output: unknown) => (typeof output === "string" ? output : JSON.stringify(output));

/** Every evaluator weighs the same, on both arms: the run score is the share of assertions passed. */
function toRun(entry: Entry): Run {
  if (entry.failure !== undefined) {
    return { score: null, graders: [], error: entry.failure.error_message };
  }
  const { row } = entry;
  // A grader here is pass or fail. Dropping a numeric score or a label would misstate the run.
  const other = Object.keys({ ...row.scores, ...row.labels });
  if (other.length > 0) {
    throw new Error(
      `${row.name}: adapter.ts reads assertions only, not scores or labels: ${other.join(", ")}`,
    );
  }
  const graders = [
    ...Object.entries(row.assertions).map(([name, a]) => ({
      name,
      passed: a.value,
      explanation: a.reason,
    })),
    // The `grader threw` prefix is how the tooling tells an errored run from a failed one.
    ...(row.evaluator_failures ?? []).map((f) => ({
      name: f.name,
      passed: false,
      explanation: `grader threw: ${f.error_message}`,
    })),
  ];
  return {
    score: graders.length > 0 ? graders.filter((g) => g.passed).length / graders.length : null,
    graders,
    // pydantic-evals records these metrics only for an instrumented agent.
    costUsd: row.metrics.cost,
    turns: row.metrics.requests,
  };
}

function toMeasured({ row }: Entry): Measured {
  if (row === undefined) {
    return {};
  }
  return {
    words: text(row.output).split(/\s+/).filter(Boolean).length,
    seconds: row.task_duration,
    turns: row.metrics.requests,
    tokens: row.metrics.output_tokens,
    cost: row.metrics.cost,
  };
}

async function exec(cmd: string[], cwd: string): Promise<number> {
  return Bun.spawn(cmd, { cwd, stdio: ["inherit", "inherit", "inherit"] }).exited;
}

async function git(cwd: string, ...args: string[]): Promise<string> {
  const proc = Bun.spawn(["git", ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${err.trim()}`);
  }
  return out;
}

/** Runs Python source with the suite's `cases.py` importable. */
async function python(suite: string, source: string, ...args: string[]): Promise<void> {
  const code = await exec(
    ["uv", "run", "--with", "pydantic-evals", "python", "-c", source, ...args],
    resolve(suite),
  );
  if (code !== 0) {
    throw new Error(`python exited ${code} in ${suite}`);
  }
}

const TAGS = `
import json, sys
from pathlib import Path
from cases import dataset

tags = {
    case.name or f"Case {i}": (case.metadata or {}).get("tags", [])
    for i, case in enumerate(dataset.cases, 1)
}
Path(sys.argv[1]).write_text(json.dumps(tags))
`;

// Replays each stored output through the current evaluators, one case at a time. Evaluators that
// call a model, or read a duration or spans that a replay lacks, keep their recorded verdicts.
const RESCORE = `
import copy, json, sys
from pathlib import Path
from pydantic import TypeAdapter
from pydantic_evals import Dataset
from pydantic_evals.dataset import increment_eval_metric, set_eval_attribute
from pydantic_evals.reporting import EvaluationReport
from cases import dataset

RECORDED = {"LLMJudge", "MaxDuration", "HasMatchingSpan"}
cases = {case.name or f"Case {i}": case for i, case in enumerate(dataset.cases, 1)}


def replayable(evaluators):
    return [e for e in evaluators if type(e).__name__ not in RECORDED]


def replay(row, case):
    present = {type(e).__name__ for e in [*case.evaluators, *dataset.evaluators]} & RECORDED
    case = copy.copy(case)
    case.inputs = row["inputs"]
    case.evaluators = replayable(case.evaluators)

    def task(_):
        for name, value in row["metrics"].items():
            increment_eval_metric(name, value)
        for name, value in row["attributes"].items():
            set_eval_attribute(name, value)
        return row["output"]

    one = Dataset(name=dataset.name, cases=[case], evaluators=replayable(dataset.evaluators))
    report = one.evaluate_sync(task, progress=False)
    if report.failures:
        raise RuntimeError(report.failures[0].error_message)
    fresh = TypeAdapter(EvaluationReport).dump_python(report, mode="json")["cases"][0]
    for field in ("assertions", "scores", "labels"):
        kept = {k: v for k, v in row[field].items() if v["source"]["name"] in present}
        row[field] = {**fresh[field], **kept}
    kept = [f for f in row.get("evaluator_failures", []) if f["name"] in present]
    row["evaluator_failures"] = fresh.get("evaluator_failures", []) + kept


source, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
for arm in ("with", "without"):
    path = source / f"{arm}.json"
    if not path.exists():
        continue
    report = json.loads(path.read_text())
    for row in report["cases"]:
        case = cases.get(row.get("source_case_name") or row["name"])
        # A case gone from the suite keeps its verdicts instead of losing them all.
        if case is not None:
            replay(row, case)
    (out / path.name).write_text(json.dumps(report, indent=2))
`;

/** Copies the suite's files to a temp dir, so a ref or a removal leaves the working tree alone. */
async function stage(suite: string, ref?: string, remove: string[] = []): Promise<string> {
  // The suite's path inside the repo, from git so a symlinked checkout still lines up.
  const prefix = (await git(suite, "rev-parse", "--show-prefix")).trim();
  const target = await mkdtemp(join(tmpdir(), "pydantic-evals-"));
  const listed = await git(suite, "ls-files", "-z", "--cached", "--others", "--exclude-standard");
  for (const file of listed.split("\0")) {
    const from = join(suite, file);
    if (file === "" || file.startsWith("runs/") || !existsSync(from) || !statSync(from).isFile()) {
      continue;
    }
    await mkdir(dirname(join(target, file)), { recursive: true });
    await copyFile(from, join(target, file));
  }
  if (ref !== undefined) {
    await Bun.write(join(target, ARTIFACT), await git(suite, "show", `${ref}:./${ARTIFACT}`));
  }
  for (const path of remove) {
    const file = relative(join("/", prefix), join("/", path));
    if (file.startsWith("..") || !existsSync(join(target, file))) {
      throw new Error(`Cannot remove ${path}: not a file or directory of ${suite}`);
    }
    // `run_evals.py` always reads the prompt, and runs an empty one as no system prompt.
    if (file === ARTIFACT) {
      await Bun.write(join(target, file), "");
    } else {
      await rm(join(target, file), { recursive: true });
    }
  }
  return target;
}

const adapter: Adapter = {
  name: "pydantic-evals",

  /** `args` go to `run_evals.py`, such as `--model`. Returns the new `<suite>/runs/<run>`. */
  async run(suiteArg, { ref, label, remove, args }) {
    const suite = resolve(suiteArg);
    const stamp = new Date().toISOString().replaceAll(":", "-").replace(".", "-");
    const suffix = (label ?? ref)?.replaceAll("/", "-");
    const output = join(suite, "runs", suffix === undefined ? stamp : `${stamp}-${suffix}`);
    const target = await stage(suite, ref, remove);
    let code: number;
    try {
      code = await exec(
        [
          "uv",
          "run",
          "--with",
          "pydantic-evals",
          "--with",
          "pydantic-ai",
          "python",
          "run_evals.py",
          ...args,
          // Last, so it wins over an `--out` among the arguments.
          "--out",
          join(output, "reports"),
        ],
        target,
      );
    } finally {
      await rm(target, { recursive: true, force: true });
    }
    if (code !== 0) {
      throw new Error(`run_evals.py exited ${code}, results in ${output}`);
    }
    // `run_evals.py` exits 0 when a task or an evaluator raised, so look in the reports.
    const errors: string[] = [];
    for (const [name, arms] of await load(output)) {
      for (const [arm, entries] of arms) {
        for (const [n, entry] of entries.entries()) {
          const run = toRun(entry);
          const threw = run.graders?.find((g) => g.explanation?.startsWith("grader threw"));
          const error = run.error ?? threw?.explanation;
          if (error != null) {
            errors.push(`  ${name}/${arm}/${n}: ${error}`);
          }
        }
      }
    }
    if (errors.length > 0) {
      throw new Error(
        [`${errors.length} runs errored, results in ${output}:`, ...errors].join("\n"),
      );
    }
    return output;
  },

  async read(path) {
    const measured = new Map<string, Measured[]>();
    const cases = [...(await load(path))].map(([name, arms]) => ({
      name,
      arms: Object.fromEntries(
        [...arms].map(([arm, entries]) => {
          measured.set(`${name}/${arm}`, entries.map(toMeasured));
          return [arm, entries.map(toRun)];
        }),
      ),
    }));
    return { result: { cases }, measured };
  },

  async tags(suite) {
    const dir = await mkdtemp(join(tmpdir(), "pydantic-evals-tags-"));
    try {
      const out = join(dir, "tags.json");
      await python(suite, TAGS, out);
      return new Map(Object.entries((await Bun.file(out).json()) as Record<string, string[]>));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  },

  /** Writes `<suite>/runs/<run>-regraded`. */
  async rescore(suite, path) {
    const out = join(resolve(suite), "runs", `${runName(path)}-regraded`);
    await rm(out, { recursive: true, force: true });
    await python(suite, RESCORE, reportsDir(path), join(out, "reports"));
    const [before, after] = await Promise.all([load(path), load(out)]);
    const flips: Flip[] = [];
    for (const [name, arms] of after) {
      for (const [arm, entries] of arms) {
        for (const [n, entry] of entries.entries()) {
          const old = before.get(name)?.get(arm)?.[n];
          if (old === undefined) {
            continue;
          }
          const verdicts = (e: Entry) => new Map(toRun(e).graders?.map((g) => [g.name, g.passed]));
          const was = verdicts(old);
          const now = verdicts(entry);
          for (const grader of new Set([...was.keys(), ...now.keys()])) {
            if (was.get(grader) !== now.get(grader)) {
              flips.push({
                grader: `${name}/${grader}`,
                run: `${name}-${arm}-${n}`,
                passed: now.get(grader),
              });
            }
          }
        }
      }
    }
    return { path: out, flips };
  },

  // A report holds no tool calls. `run_evals.py` gives its agent no tools, so each list is empty,
  // and would stay empty, wrongly, if the agent gained some.
  async traces(path) {
    const cells = new Map<string, Transcript[]>();
    for (const [name, arms] of await load(path)) {
      for (const [arm, entries] of arms) {
        cells.set(
          `${name}/${arm}`,
          entries.map(({ row }) => ({
            reply: row === undefined ? undefined : text(row.output),
            calls: [],
          })),
        );
      }
    }
    return cells;
  },

  label: runName,
};

export default adapter;
