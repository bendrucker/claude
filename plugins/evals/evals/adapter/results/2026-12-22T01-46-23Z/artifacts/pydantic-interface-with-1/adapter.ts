/**
 * Climb adapter for this repo's pydantic-evals suite. The artifact under test is `prompt.txt`.
 *
 * A stored result is a run directory's `reports/`, holding `with.json` and `without.json`.
 * Any of the run directory, `reports/`, or one of the two files names it.
 *
 * Only type imports come from `./evals`, so this file needs no npm packages of its own.
 */
import { existsSync, statSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, normalize, relative, resolve } from "node:path";
import { $ } from "bun";
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";

const PROMPT = "prompt.txt";
const ARMS = ["with", "without"] as const;
type Arm = (typeof ARMS)[number];
const UV = ["uv", "run", "--with", "pydantic-evals", "--with", "pydantic-ai", "python"];

interface Verdict {
  value: unknown;
  reason?: string | null;
  source?: { name: string };
}

interface Graded {
  assertions: Record<string, Verdict>;
  scores: Record<string, Verdict>;
  labels: Record<string, Verdict>;
  evaluator_failures: { name: string; error_message: string; source?: { name: string } }[];
}

interface ReportCase extends Graded {
  name: string;
  source_case_name?: string | null;
  output: unknown;
  metrics: Record<string, number>;
  attributes: Record<string, unknown>;
  task_duration: number;
}

interface ReportFailure {
  name: string;
  source_case_name?: string | null;
  error_message: string;
}

interface Report {
  cases: ReportCase[];
  failures: ReportFailure[];
}

/** One stored run: a graded case, or a task that raised. */
interface Entry {
  case: string;
  arm: Arm;
  n: number;
  done?: ReportCase;
  failed?: ReportFailure;
}

const hasReports = (dir: string) => ARMS.some((arm) => existsSync(join(dir, `${arm}.json`)));

function reportsDir(path: string): string {
  const full = resolve(path);
  const candidates = full.endsWith(".json") ? [dirname(full)] : [full, join(full, "reports")];
  const found = candidates.find(hasReports);
  if (found === undefined) {
    throw new Error(`No with.json or without.json at ${path}`);
  }
  return found;
}

const runDir = (reports: string) => (basename(reports) === "reports" ? dirname(reports) : reports);

async function readReports(dir: string): Promise<Map<Arm, Report>> {
  const reports = new Map<Arm, Report>();
  for (const arm of ARMS) {
    const file = Bun.file(join(dir, `${arm}.json`));
    if (await file.exists()) {
      reports.set(arm, (await file.json()) as Report);
    }
  }
  return reports;
}

/** `capital-france [2/2]` is repeat 2. A run without repeats has no suffix. */
const repeatOf = (name: string) => Number(/\[(\d+)\/\d+\]$/.exec(name)?.[1] ?? 1);

/** Every stored run, numbered from 0 within its case and arm in repeat order. */
function entries(reports: Map<Arm, Report>): Entry[] {
  return [...reports].flatMap(([arm, report]) => {
    const all = [
      ...report.cases.map((done) => ({ row: done, done })),
      ...report.failures.map((failed) => ({ row: failed, failed })),
    ].toSorted((a, b) => repeatOf(a.row.name) - repeatOf(b.row.name));
    const seen = new Map<string, number>();
    return all.map(({ row, ...kind }): Entry => {
      const name = row.source_case_name ?? row.name;
      const n = seen.get(name) ?? 0;
      seen.set(name, n + 1);
      return { case: name, arm, n, ...kind };
    });
  });
}

const text = (output: unknown) => (typeof output === "string" ? output : JSON.stringify(output));

const threw = (c: ReportCase) =>
  c.evaluator_failures.map((f) => `${f.name}: ${f.error_message}`).join("; ");

function toRun({ done, failed }: Entry) {
  if (done === undefined) {
    return { score: null, graders: [], error: failed?.error_message ?? "task failed" };
  }
  // A numeric score has no pass or fail, so dropping it silently would misstate the run's score.
  const numeric = Object.keys(done.scores);
  if (numeric.length > 0) {
    throw new Error(`Numeric evaluator scores are not supported: ${numeric.join(", ")}`);
  }
  const graders = Object.entries(done.assertions).map(([name, a]) => ({
    name,
    passed: a.value === true,
    weight: 1,
    scored: true,
    withOnly: false,
    explanation: a.reason ?? null,
  }));
  const passed = graders.filter((g) => g.passed).length;
  return {
    score: graders.length === 0 ? null : passed / graders.length,
    graders,
    // The tooling leaves a run whose grader threw out of the pool.
    error: done.evaluator_failures.length > 0 ? `grader threw: ${threw(done)}` : null,
    costUsd: done.metrics.cost ?? null,
    turns: done.metrics.requests ?? null,
  };
}

/** `metrics` holds usage only when the run was instrumented, so those measures are often absent. */
function measure({ done }: Entry) {
  if (done === undefined) {
    return {};
  }
  return {
    words: text(done.output).split(/\s+/).filter(Boolean).length,
    turns: done.metrics.requests,
    seconds: done.task_duration,
    tokens: done.metrics.output_tokens,
    cost: done.metrics.cost,
  };
}

/**
 * Run inside `uv`, against the suite's own `cases.py`. `regrade` replays each recorded output as
 * the task, so the current evaluators grade it with no model call. A custom evaluator that calls
 * a model itself would still call it.
 */
const HELPER = `
import copy, json, sys

mode, suite, source, target = sys.argv[1:]
sys.path.insert(0, suite)

from pydantic import TypeAdapter
from pydantic_evals.dataset import Dataset, increment_eval_metric, set_eval_attribute
from pydantic_evals.reporting import EvaluationReport
from cases import dataset

# These need a model call, or timing and spans that a stored report cannot replay.
SKIPPED = {"LLMJudge", "MaxDuration", "HasMatchingSpan"}
cases = {case.name: case for case in dataset.cases}


def kept(evaluators):
    return [e for e in evaluators if type(e).__name__ not in SKIPPED]


def regrade(run):
    case = cases.get(run["case"])
    if case is None:
        return None
    skipped = {type(e).__name__ for e in [*case.evaluators, *dataset.evaluators]} & SKIPPED

    def task(_inputs):
        for name, value in run["attributes"].items():
            set_eval_attribute(name, value)
        for name, amount in run["metrics"].items():
            increment_eval_metric(name, amount)
        return run["output"]

    replayed = copy.copy(case)
    replayed.evaluators = kept(case.evaluators)
    one = Dataset(name=dataset.name, cases=[replayed], evaluators=kept(dataset.evaluators))
    report = one.evaluate_sync(task, progress=False)
    if report.failures:
        raise RuntimeError(report.failures[0].error_message)
    graded = TypeAdapter(EvaluationReport).dump_python(report, mode="json")["cases"][0]
    return {"skipped": sorted(skipped), "graded": graded}


if mode == "tags":
    result = {name: (case.metadata or {}).get("tags", []) for name, case in cases.items()}
else:
    with open(source) as f:
        result = [regrade(run) for run in json.load(f)]
with open(target, "w") as f:
    json.dump(result, f)
`;

async function helper<T>(suite: string, mode: "tags" | "regrade", input: unknown): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "pydantic-adapter-"));
  try {
    const [script, source, target] = ["helper.py", "in.json", "out.json"].map((f) => join(dir, f));
    await Bun.write(script!, HELPER);
    await Bun.write(source!, JSON.stringify(input));
    const proc = await $`${UV} -B ${script} ${mode} ${resolve(suite)} ${source} ${target}`
      .cwd(resolve(suite))
      .nothrow()
      .quiet();
    if (proc.exitCode !== 0) {
      throw new Error(`${mode} helper exited ${proc.exitCode}:\n${proc.stderr.toString()}`);
    }
    return (await Bun.file(target!).json()) as T;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Splits `--case` globs off the arguments, since `run_evals.py` has no such option. */
function splitCases(args: string[]): [globs: string[], rest: string[]] {
  const globs: string[] = [];
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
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
 * Copies the suite as it stands in the working tree, then reads the prompt at `ref`, so every ref
 * is graded by the same cases. Removing the prompt empties it, which runs with no system prompt.
 */
async function stage(
  suite: string,
  into: string,
  ref: string | undefined,
  remove: string[],
  globs: string[],
): Promise<void> {
  const listed = await $`git -C ${suite} ls-files -z --cached --others --exclude-standard`.text();
  for (const path of listed.split("\0")) {
    const hidden = path.split("/").some((part) => part.startsWith("."));
    const source = join(suite, path);
    if (path === "" || hidden || path.startsWith("evals/")) {
      continue;
    }
    if (statSync(source, { throwIfNoEntry: false })?.isFile()) {
      await Bun.write(join(into, path), Bun.file(source));
    }
  }
  if (ref !== undefined) {
    const prompt = await $`git -C ${suite} show ${`${ref}:./${PROMPT}`}`.quiet().text();
    await Bun.write(join(into, PROMPT), prompt);
  }
  if (remove.length > 0) {
    const root = (await $`git -C ${suite} rev-parse --show-toplevel`.text()).trim();
    const artifact = join(relative(root, suite), PROMPT);
    const other = remove.filter((path) => normalize(path) !== artifact);
    if (other.length > 0) {
      throw new Error(`--remove takes only ${artifact}, not ${other.join(", ")}`);
    }
    await Bun.write(join(into, PROMPT), "");
  }
  if (globs.length > 0) {
    const cases = Bun.file(join(into, "cases.py"));
    const filter = `
import fnmatch as _fnmatch
dataset.cases[:] = [c for c in dataset.cases if any(_fnmatch.fnmatchcase(c.name, g) for g in ${JSON.stringify(globs)})]
if not dataset.cases:
    raise SystemExit("No case matches --case")
`;
    await Bun.write(join(into, "cases.py"), (await cases.text()) + filter);
  }
}

const adapter: Adapter = {
  name: "pydantic-evals",

  async run(suiteArg, { ref, label, remove = [], args }) {
    const suite = resolve(suiteArg);
    const [globs, rest] = splitCases(args);
    const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
    const suffix = (label ?? ref)?.replaceAll("/", "-");
    const out = join(suite, "runs", suffix ? `${stamp}-${suffix}` : stamp, "reports");
    const staged = await mkdtemp(join(tmpdir(), "pydantic-adapter-"));
    let code: number;
    try {
      await stage(suite, staged, ref, remove, globs);
      const proc = Bun.spawn([...UV, "-B", "run_evals.py", ...rest, "--out", out], {
        cwd: staged,
        env: process.env,
        stdio: ["inherit", "inherit", "inherit"],
      });
      code = await proc.exited;
    } finally {
      await rm(staged, { recursive: true, force: true });
    }
    if (code !== 0) {
      throw new Error(`run_evals.py exited ${code}, results in ${out}`);
    }
    const missing = ARMS.filter((arm) => !existsSync(join(out, `${arm}.json`)));
    if (missing.length > 0) {
      throw new Error(`run_evals.py wrote no ${missing.join(" or ")} report in ${out}`);
    }
    // pydantic-evals exits clean when a task or evaluator raises, and only records it.
    const errored = entries(await readReports(out)).flatMap((e) => {
      const error = toRun(e).error;
      return error === null ? [] : [`  ${e.case}/${e.arm}/${e.n}: ${error}`];
    });
    if (errored.length > 0) {
      throw new Error(`${errored.length} runs errored, results in ${out}:\n${errored.join("\n")}`);
    }
    return out;
  },

  async read(path) {
    const cases = new Map<string, Record<string, ReturnType<typeof toRun>[]>>();
    const measured: Loaded["measured"] = new Map();
    for (const e of entries(await readReports(reportsDir(path)))) {
      const arms = cases.get(e.case) ?? {};
      (arms[e.arm] ??= []).push(toRun(e));
      cases.set(e.case, arms);
      const key = `${e.case}/${e.arm}`;
      measured.set(key, [...(measured.get(key) ?? []), measure(e)]);
    }
    return { result: { cases: [...cases].map(([name, arms]) => ({ name, arms })) }, measured };
  },

  async tags(suite) {
    return new Map(Object.entries(await helper<Record<string, string[]>>(suite, "tags", null)));
  },

  async rescore(suite, path) {
    const dir = reportsDir(path);
    const reports = await readReports(dir);
    const runs = entries(reports).filter((e) => e.done !== undefined);
    const fresh = await helper<({ skipped: string[]; graded: Graded } | null)[]>(
      suite,
      "regrade",
      runs.map(({ case: name, done }) => ({
        case: name,
        output: done!.output,
        metrics: done!.metrics,
        attributes: done!.attributes,
      })),
    );
    const flips: Flip[] = [];
    for (const [i, { case: name, arm, n, done }] of runs.entries()) {
      const next = fresh[i];
      // A case no longer in the suite keeps its recorded verdicts.
      if (!next) {
        continue;
      }
      const { skipped, graded } = next;
      const recorded = (v: { source?: { name: string } }) => skipped.includes(v.source?.name ?? "");
      const merge = (old: Record<string, Verdict>, now: Record<string, Verdict>) => ({
        ...Object.fromEntries(Object.entries(old).filter(([, v]) => recorded(v))),
        ...now,
      });
      const before = done!.assertions;
      done!.assertions = merge(before, graded.assertions);
      done!.scores = merge(done!.scores, graded.scores);
      done!.labels = merge(done!.labels, graded.labels);
      done!.evaluator_failures = [
        ...done!.evaluator_failures.filter(recorded),
        ...graded.evaluator_failures,
      ];
      for (const grader of new Set([...Object.keys(before), ...Object.keys(done!.assertions)])) {
        const was = before[grader]?.value;
        const now = done!.assertions[grader]?.value;
        if (was !== now) {
          flips.push({
            grader: `${name}/${grader}`,
            run: `${name}-${arm}-${n}`,
            passed: now === undefined ? undefined : now === true,
          });
        }
      }
    }
    const out = join(`${runDir(dir)}-regraded`, "reports");
    for (const [arm, report] of reports) {
      await Bun.write(join(out, `${arm}.json`), JSON.stringify(report, null, 2));
    }
    return { path: out, flips };
  },

  // A report records no tool calls, and `run_evals.py` gives the agent no tools, so `calls` is
  // empty. If the agent gains tools, this has to start reading them from somewhere.
  async traces(path) {
    const cells = new Map<string, Transcript[]>();
    for (const e of entries(await readReports(reportsDir(path)))) {
      const key = `${e.case}/${e.arm}`;
      const runs = cells.get(key) ?? [];
      runs[e.n] = { reply: e.done && text(e.done.output), calls: [] };
      cells.set(key, runs);
    }
    return cells;
  },

  label: (path) => basename(runDir(reportsDir(path))),
};

export default adapter;
