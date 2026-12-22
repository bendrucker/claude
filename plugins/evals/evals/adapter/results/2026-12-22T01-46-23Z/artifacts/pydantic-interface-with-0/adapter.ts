/**
 * Climb-tooling adapter for this pydantic-evals suite. A suite is the directory holding
 * `run_evals.py`, `cases.py`, and `prompt.txt`. A stored result is a directory holding
 * `with.json` and `without.json` (directly or under `reports/`), one `EvaluationReport` each.
 *
 * Only Bun and Node built-ins are imported at runtime, the `evals/` imports are types.
 */
import { existsSync, statSync } from "node:fs";
import { cp, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";

const ARMS = ["with", "without"] as const;
const PROMPT = "prompt.txt";
const UV = ["uv", "run", "--with", "pydantic-evals", "--with", "pydantic-ai", "python"];

interface Assertion {
  value: boolean;
  reason?: string | null;
}

/** The fields of a serialized `ReportCase` or `ReportCaseFailure` read here. */
interface ReportRun {
  name: string;
  source_case_name?: string | null;
  output?: unknown;
  assertions?: Record<string, Assertion>;
  scores?: Record<string, unknown>;
  labels?: Record<string, unknown>;
  metrics?: Record<string, number>;
  task_duration?: number;
  evaluator_failures?: { name: string; error_message: string }[];
  /** Set on a failure, whose task raised. */
  error_message?: string;
}

interface Report {
  cases: ReportRun[];
  failures?: ReportRun[];
}

/** `<case>/<arm>` to that cell's runs in repeat order. */
type Cells = Map<string, { name: string; arm: string; runs: ReportRun[] }>;

const hasReports = (dir: string) => ARMS.some((arm) => existsSync(join(dir, `${arm}.json`)));

/** The directory holding a stored result's reports. A `.json` path means its directory. */
function reportsDir(path: string): string {
  const given = path.endsWith(".json") ? dirname(resolve(path)) : resolve(path);
  const found = [given, join(given, "reports")].find(hasReports);
  if (found === undefined) {
    throw new Error(`No with.json or without.json in ${path}`);
  }
  return found;
}

/** The repeat index in `<case> [<i>/<n>]`, which a single-repeat name lacks. */
const repeatOf = (run: ReportRun) => Number(/ \[(\d+)\/\d+\]$/.exec(run.name)?.[1] ?? 1);
const caseOf = (run: ReportRun) => run.source_case_name ?? run.name;

async function readCells(dir: string): Promise<Cells> {
  const cells: Cells = new Map();
  for (const arm of ARMS) {
    const file = Bun.file(join(dir, `${arm}.json`));
    if (!(await file.exists())) {
      continue;
    }
    const report = (await file.json()) as Report;
    if (!Array.isArray(report.cases)) {
      throw new Error(`${file.name} is not an EvaluationReport`);
    }
    for (const run of [...report.cases, ...(report.failures ?? [])]) {
      const name = caseOf(run);
      const key = `${name}/${arm}`;
      const cell = cells.get(key) ?? { name, arm, runs: [] };
      cell.runs.push(run);
      cells.set(key, cell);
    }
  }
  for (const cell of cells.values()) {
    cell.runs.sort((a, b) => repeatOf(a) - repeatOf(b));
  }
  return cells;
}

/** Why a run has no verdict to count. `grader threw` is the prefix the pooling looks for. */
function errorOf(run: ReportRun): string | undefined {
  if (run.error_message !== undefined) {
    return run.error_message;
  }
  const threw = run.evaluator_failures?.[0];
  return threw && `grader threw: ${threw.name}: ${threw.error_message}`;
}

const replyOf = ({ output }: ReportRun) =>
  output === undefined || output === null
    ? undefined
    : typeof output === "string"
      ? output
      : JSON.stringify(output);

/** A run in the shape of `evals/result.ts`. Every assertion weighs 1 and scores on both arms. */
function toRun(run: ReportRun) {
  const extra = Object.keys({ ...run.scores, ...run.labels });
  if (extra.length > 0) {
    // Dropping them would report a score that ignores part of the suite.
    throw new Error(`Only boolean assertions are supported, ${run.name} has ${extra.join(", ")}`);
  }
  const error = errorOf(run);
  const graders = Object.entries(run.assertions ?? {}).map(([name, a]) => ({
    name,
    passed: a.value,
    weight: 1,
    scored: true,
    withOnly: false,
    explanation: a.reason ?? null,
  }));
  const score =
    error !== undefined || graders.length === 0
      ? null
      : graders.filter((g) => g.passed).length / graders.length;
  return {
    score,
    graders,
    error: error ?? null,
    costUsd: run.metrics?.cost ?? null,
    turns: run.metrics?.requests ?? null,
  };
}

/** `metrics` is filled only when pydantic-ai is instrumented, so those measures may be absent. */
function measuresOf(run: ReportRun) {
  if (run.error_message !== undefined) {
    return {};
  }
  return {
    words: replyOf(run)?.split(/\s+/).filter(Boolean).length,
    seconds: run.task_duration,
    turns: run.metrics?.requests,
    tokens: run.metrics?.output_tokens,
    cost: run.metrics?.cost,
  };
}

async function load(path: string): Promise<Loaded> {
  const cells = await readCells(reportsDir(path));
  const cases = new Map<string, Record<string, ReturnType<typeof toRun>[]>>();
  const measured: Loaded["measured"] = new Map();
  for (const [key, { name, arm, runs }] of cells) {
    cases.set(name, { ...cases.get(name), [arm]: runs.map(toRun) });
    measured.set(key, runs.map(measuresOf));
  }
  return { result: { cases: [...cases].map(([name, arms]) => ({ name, arms })) }, measured };
}

/** Runs Python in the suite directory with the suite's dependencies. */
async function python(cwd: string, script: string, args: string[]): Promise<void> {
  const proc = Bun.spawn([...UV, "-c", script, ...args], {
    cwd,
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
    stdio: ["ignore", "inherit", "inherit"],
  });
  const code = await proc.exited;
  if (code !== 0) {
    throw new Error(`python exited ${code} in ${cwd}`);
  }
}

const TAGS = `
import json, sys
from cases import dataset

tags = {c.name: list((c.metadata or {}).get("tags", [])) for c in dataset.cases}
with open(sys.argv[1], "w") as f:
    json.dump(tags, f)
`;

/**
 * Replays each stored output through the current evaluators, so no model is called for the task.
 * Evaluators that judge with a model, or read timing or spans a replay lacks, keep their
 * recorded verdicts. A custom evaluator that does either is not detected.
 */
const RESCORE = `
import copy, json, sys
from pathlib import Path
from cases import dataset

KEEP = {"LLMJudge", "GEval", "MaxDuration", "HasMatchingSpan"}
source, out = Path(sys.argv[1]), Path(sys.argv[2])
cases = {c.name: c for c in dataset.cases}
kind = lambda e: type(e).__name__


def replay(run, case):
    case = copy.copy(case)
    case.inputs = run["inputs"]
    every = [*case.evaluators, *dataset.evaluators]
    kept = {kind(e) for e in every if kind(e) in KEEP}
    case.evaluators = [e for e in case.evaluators if kind(e) not in KEEP]
    single = type(dataset)(
        name=dataset.name,
        cases=[case],
        evaluators=[e for e in dataset.evaluators if kind(e) not in KEEP],
    )
    report = single.evaluate_sync(lambda _: run["output"], progress=False)
    if report.failures:
        raise RuntimeError(report.failures[0].error_message)
    fresh = report.cases[0]
    for field in ("assertions", "scores", "labels"):
        old = {k: v for k, v in run[field].items() if v["source"]["name"] in kept}
        new = {
            k: {"name": r.name, "value": r.value, "reason": r.reason,
                "source": {"name": r.source.name, "arguments": r.source.arguments}}
            for k, r in getattr(fresh, field).items()
        }
        run[field] = {**old, **new}
    run["evaluator_failures"] = [
        {"name": f.name, "error_message": f.error_message} for f in fresh.evaluator_failures
    ]


out.mkdir(parents=True, exist_ok=True)
for arm in ("with", "without"):
    path = source / (arm + ".json")
    if not path.exists():
        continue
    report = json.loads(path.read_text())
    for run in report["cases"]:
        case = cases.get(run.get("source_case_name") or run["name"])
        # A case gone from the suite keeps its recorded verdicts.
        if case is not None:
            replay(run, case)
    (out / path.name).write_text(json.dumps(report, indent=2))
`;

async function git(cwd: string, args: string[]): Promise<string> {
  const proc = Bun.spawn(["git", ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) {
    throw new Error(`git ${args.join(" ")}: ${err.trim()}`);
  }
  return out;
}

/** Splits `--case` globs off the arguments, which `run_evals.py` does not take. */
function splitCases(args: string[]): [globs: string[], rest: string[]] {
  const globs: string[] = [];
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? "";
    if (arg.startsWith("--case=")) {
      globs.push(arg.slice("--case=".length));
    } else if (arg === "--case") {
      globs.push(args[++i] ?? "");
    } else {
      rest.push(arg);
    }
  }
  return [globs, rest];
}

/**
 * Copies the suite's working tree to `root`, with `prompt.txt`, the artifact under test, read
 * at `ref`. Cases and evaluators stay current, so every ref is graded alike.
 */
async function stage(
  suite: string,
  root: string,
  ref: string | undefined,
  remove: string[],
  globs: string[],
): Promise<void> {
  const files = await git(suite, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]);
  for (const file of files.split("\0").filter(Boolean)) {
    const from = join(suite, file);
    // Skips files deleted from the working tree and anything that is not a regular file.
    if (existsSync(from) && statSync(from).isFile()) {
      await cp(from, join(root, file));
    }
  }
  if (ref !== undefined) {
    await Bun.write(join(root, PROMPT), await git(suite, ["show", `${ref}:./${PROMPT}`]));
  }
  const repo = (await git(suite, ["rev-parse", "--show-toplevel"])).trim();
  for (const path of remove) {
    const local = relative(resolve(suite), join(repo, path));
    const target = join(root, local);
    if (local === "" || local.startsWith("..") || !existsSync(target)) {
      throw new Error(`--remove ${path} names nothing in the suite`);
    }
    await rm(target, { recursive: true });
    // run_evals.py reads the prompt unconditionally, and treats an empty one as none.
    if (local === PROMPT) {
      await Bun.write(target, "");
    }
  }
  if (globs.length > 0) {
    const list = JSON.stringify(globs);
    const cases = join(root, "cases.py");
    await Bun.write(
      cases,
      `${await Bun.file(cases).text()}
import fnmatch as _fnmatch

dataset.cases[:] = [c for c in dataset.cases if any(_fnmatch.fnmatchcase(c.name, g) for g in ${list})]
if not dataset.cases:
    raise SystemExit("No case matches --case")
`,
    );
  }
}

async function withTemp<T>(body: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "pydantic-adapter-"));
  try {
    return await body(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** The run's own directory name, looking past a `reports/` level, which every run shares. */
function label(path: string): string {
  const dir = reportsDir(path);
  const shared = /^reports((?:-regraded)*)$/.exec(basename(dir));
  return shared ? `${basename(dirname(dir))}${shared[1]}` : basename(dir);
}

const adapter: Adapter = {
  name: "pydantic-evals",

  async run(suite, { ref, label: suffix, remove = [], args }) {
    const [globs, rest] = splitCases(args);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const name = suffix ?? ref?.replaceAll("/", "-");
    const output = resolve(suite, "reports", name === undefined ? stamp : `${stamp}-${name}`);
    await withTemp(async (root) => {
      await stage(resolve(suite), root, ref, remove, globs);
      await mkdir(output, { recursive: true });
      // `--out` comes last so it wins over one passed through.
      const proc = Bun.spawn([...UV, "run_evals.py", ...rest, "--out", output], {
        cwd: root,
        env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
        stdio: ["inherit", "inherit", "inherit"],
      });
      const code = await proc.exited;
      if (code !== 0) {
        throw new Error(`run_evals.py exited ${code}, results in ${output}`);
      }
    });
    const missing = ARMS.filter((arm) => !existsSync(join(output, `${arm}.json`)));
    if (missing.length > 0) {
      throw new Error(`run_evals.py wrote no ${missing.join(" or ")} report in ${output}`);
    }
    // pydantic-evals records a raising task or evaluator in the report and exits 0.
    const errors = [...(await readCells(output))].flatMap(([key, { runs }]) =>
      runs.flatMap((run, i) => {
        const error = errorOf(run);
        return error === undefined ? [] : [`  ${key}/${i}: ${error}`];
      }),
    );
    if (errors.length > 0) {
      throw new Error(
        [`${errors.length} runs errored, results in ${output}:`, ...errors].join("\n"),
      );
    }
    return output;
  },

  read: load,

  async tags(suite) {
    return withTemp(async (dir) => {
      const out = join(dir, "tags.json");
      await python(resolve(suite), TAGS, [out]);
      return new Map(Object.entries((await Bun.file(out).json()) as Record<string, string[]>));
    });
  },

  async rescore(suite, path) {
    const source = reportsDir(path);
    // A sibling of the reports, which stays inside the run when they sit under `reports/`.
    const out = `${source}-regraded`;
    await rm(out, { recursive: true, force: true });
    await python(resolve(suite), RESCORE, [source, out]);
    const [before, after] = await Promise.all([readCells(source), readCells(out)]);
    const flips: Flip[] = [];
    for (const [key, { name, arm, runs }] of after) {
      runs.forEach((next, i) => {
        const was = before.get(key)?.runs[i]?.assertions ?? {};
        const now = next.assertions ?? {};
        for (const grader of new Set([...Object.keys(was), ...Object.keys(now)])) {
          if (was[grader]?.value !== now[grader]?.value) {
            flips.push({
              grader: `${name}/${grader}`,
              run: `${name}-${arm}-${i}`,
              passed: now[grader]?.value,
            });
          }
        }
      });
    }
    return { path: out, flips };
  },

  // The reports hold no tool calls, and the agent under test has no tools.
  async traces(path) {
    const cells = await readCells(reportsDir(path));
    return new Map<string, Transcript[]>(
      [...cells].map(([key, { runs }]) => [
        key,
        runs.map((run) => ({ reply: replyOf(run), calls: [] })),
      ]),
    );
  },

  label,
};

export default adapter;
