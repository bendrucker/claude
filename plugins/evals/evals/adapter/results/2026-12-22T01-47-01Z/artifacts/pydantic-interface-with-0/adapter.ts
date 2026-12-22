import { existsSync } from "node:fs";
import { cp, lstat, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { $ } from "bun";
// Types only, so this file loads without the packages `evals/` depends on.
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";
import type { Measured } from "./evals/trace";

/** The artifact under test, relative to the suite. Everything else in the suite grades it. */
const ARTIFACT = "prompt.txt";
/** The experiments `run_evals.py` stores, one `<arm>.json` report each. */
const ARMS = ["with", "without"] as const;
const PYTHON = ["uv", "run", "--with", "pydantic-evals", "--with", "pydantic-ai", "python"];

type LoadedRun = NonNullable<Loaded["result"]["cases"][number]["arms"][string]>[number];

/** The parts of a stored pydantic-evals `EvaluationReport` read here. */
interface Verdict {
  value: boolean;
  reason?: string | null;
}
interface ReportCase {
  /** `<case> [<k>/<n>]` when the run repeats its cases, and the plain case name otherwise. */
  name: string;
  source_case_name?: string | null;
  output: unknown;
  metrics: Record<string, number>;
  scores: Record<string, { value: number }>;
  assertions: Record<string, Verdict>;
  task_duration: number;
  evaluator_failures?: { name: string; error_message: string }[];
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

/** One repeat of a case on one arm, whether its task returned or raised. */
type Entry = { ok: true; run: ReportCase } | { ok: false; run: ReportFailure };

/**
 * A stored run from its directory, the `reports/` inside it, or one report file. A bare
 * `reports/` beside `run_evals.py`, the script's default output, is a run of its own.
 */
function locate(path: string): { dir: string; reports: string } {
  const given = resolve(path);
  const at = given.endsWith(".json") ? dirname(given) : given;
  if (basename(at) !== "reports") {
    const nested = join(at, "reports");
    return { dir: at, reports: existsSync(nested) ? nested : at };
  }
  const parent = dirname(at);
  return { dir: existsSync(join(parent, "run_evals.py")) ? at : parent, reports: at };
}

/** The arms a stored run holds, as `[arm, report path]`. */
function storedArms(path: string): [arm: string, file: string][] {
  const { reports } = locate(path);
  const found = ARMS.map((arm): [string, string] => [arm, join(reports, `${arm}.json`)]).filter(
    ([, file]) => existsSync(file),
  );
  if (found.length === 0) {
    throw new Error(`No ${ARMS.map((arm) => `${arm}.json`).join(" or ")} in ${reports}`);
  }
  return found;
}

/**
 * Every run of each case and arm, in repeat order. A report lists the runs whose task raised
 * apart from the rest, so the order comes from the `[<k>/<n>]` in each name.
 */
async function entries(path: string): Promise<Map<string, Map<string, Entry[]>>> {
  const cases = new Map<string, Map<string, Entry[]>>();
  for (const [arm, file] of storedArms(path)) {
    const report = (await Bun.file(file).json()) as Report;
    if (!Array.isArray(report.cases) || !Array.isArray(report.failures)) {
      throw new Error(`${file} is not a pydantic-evals EvaluationReport`);
    }
    const all: Entry[] = [
      ...report.cases.map((run) => ({ ok: true as const, run })),
      ...report.failures.map((run) => ({ ok: false as const, run })),
    ];
    const repeat = ({ run }: Entry) => Number(/ \[(\d+)\/\d+\]$/.exec(run.name)?.[1] ?? 0);
    for (const entry of all) {
      const name = entry.run.source_case_name ?? entry.run.name;
      const arms = cases.get(name) ?? new Map<string, Entry[]>();
      arms.set(arm, [...(arms.get(arm) ?? []), entry].toSorted((a, b) => repeat(a) - repeat(b)));
      cases.set(name, arms);
    }
  }
  return cases;
}

const replyOf = (output: unknown) => (typeof output === "string" ? output : JSON.stringify(output));

/**
 * Each assertion is a grader, and a run scores its assertions' pass rate, as pydantic-evals
 * reports it. Numeric evaluator scores have no pass mark or fixed range, so they stay unscored
 * under `metrics`. An evaluator that raised leaves no assertion, so its run counts as errored
 * instead of scoring on the evaluators that remain.
 */
function toRun(entry: Entry): LoadedRun {
  if (!entry.ok) {
    return { score: null, graders: [], error: entry.run.error_message };
  }
  const { assertions, scores, metrics, evaluator_failures: threw } = entry.run;
  const verdicts = Object.entries(assertions);
  const passed = verdicts.filter(([, a]) => a.value).length;
  const failures = threw ?? [];
  return {
    score: failures.length > 0 || verdicts.length === 0 ? null : passed / verdicts.length,
    graders: [
      ...verdicts.map(([name, a]) => ({ name, passed: a.value, explanation: a.reason })),
      // `runError` recognizes a raised grader by this prefix.
      ...failures.map((f) => ({
        name: f.name,
        passed: false,
        explanation: `grader threw: ${f.error_message}`,
      })),
    ],
    costUsd: metrics.cost,
    turns: metrics.requests,
    metrics: {
      ...metrics,
      ...Object.fromEntries(Object.entries(scores).map(([name, s]) => [name, s.value])),
    },
  };
}

/** The usage metrics are only there when the task ran instrumented, and are absent otherwise. */
function toMeasured(entry: Entry): Measured {
  if (!entry.ok) {
    return {};
  }
  const { output, metrics, task_duration } = entry.run;
  return {
    words: replyOf(output).split(/\s+/).filter(Boolean).length,
    turns: metrics.requests,
    seconds: task_duration,
    tokens: metrics.output_tokens,
    cost: metrics.cost,
  };
}

async function read(path: string): Promise<Loaded> {
  const stored = await entries(path);
  const measured: Loaded["measured"] = new Map();
  const cases = [...stored].map(([name, arms]) => {
    for (const [arm, runs] of arms) {
      measured.set(`${name}/${arm}`, runs.map(toMeasured));
    }
    return {
      name,
      arms: Object.fromEntries([...arms].map(([arm, runs]) => [arm, runs.map(toRun)])),
    };
  });
  return { result: { cases }, measured };
}

/** Every run in a result as `[case, arm, run index, run]`. */
function* eachRun({ result }: Loaded): Iterable<[string, string, number, LoadedRun]> {
  for (const c of result.cases) {
    for (const [arm, runs] of Object.entries(c.arms)) {
      for (const [n, run] of runs.entries()) {
        yield [c.name, arm, n, run];
      }
    }
  }
}

/** Runs a script in the suite directory, where it can import the suite, and returns its stdout. */
async function python(suite: string, script: string, args: string[] = []): Promise<string> {
  const proc = Bun.spawn([...PYTHON, "-B", "-c", script, ...args], {
    cwd: resolve(suite),
    stdio: ["ignore", "pipe", "pipe"],
  });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) {
    throw new Error(`python exited ${code} in ${resolve(suite)}:\n${err.trim()}`);
  }
  return out;
}

/** Loads the suite's cases by name, naming an unnamed one by position as pydantic-evals does. */
const LOAD = `
import contextlib, json, sys
with contextlib.redirect_stdout(sys.stderr):
    from cases import dataset
cases = {case.name or f"Case {i}": case for i, case in enumerate(dataset.cases, 1)}
`;

const TAGS = `${LOAD}
print(json.dumps({name: list((case.metadata or {}).get("tags", [])) for name, case in cases.items()}))
`;

/**
 * Runs the suite's current evaluators over stored outputs, for each `<report> <out>` pair of
 * arguments. A case no longer in the suite keeps its verdicts. An evaluator that raises stops
 * the script before it writes anything.
 */
const RESCORE = `${LOAD}
import asyncio
from collections.abc import Mapping
from pathlib import Path
from pydantic_evals.evaluators import EvaluationReason, EvaluatorContext

class StoredContext(EvaluatorContext):
    @property
    def span_tree(self):
        raise RuntimeError("a stored run keeps no spans, so this evaluator needs a new run")

def same(value, stored):
    try:
        return json.loads(json.dumps(value)) == stored
    except TypeError:
        return True

async def rescore(run, case):
    # Verdicts judge the question the stored output answered, even if the case asks another now.
    ctx = StoredContext(
        name=case.name,
        inputs=case.inputs if same(case.inputs, run["inputs"]) else run["inputs"],
        metadata=case.metadata,
        expected_output=case.expected_output,
        output=run["output"],
        duration=run["task_duration"],
        _span_tree=None,
        attributes=run["attributes"],
        metrics=run["metrics"],
    )
    fresh = {"assertions": {}, "scores": {}, "labels": {}}
    seen = set()
    for evaluator in [*case.evaluators, *dataset.evaluators]:
        default = evaluator.get_default_evaluation_name()
        try:
            result = await evaluator.evaluate_async(ctx)
        except Exception as e:
            e.add_note(f"raised by {default} on {run['name']}")
            raise
        spec = evaluator.as_spec()
        for base, value in (result if isinstance(result, Mapping) else {default: result}).items():
            # pydantic-evals numbers a repeated name from 2.
            name, n = base, 2
            while name in seen:
                name, n = f"{base}_{n}", n + 1
            seen.add(name)
            reason = None
            if isinstance(value, EvaluationReason):
                value, reason = value.value, value.reason
            kind = "assertions" if isinstance(value, bool) else "labels" if isinstance(value, str) else "scores"
            fresh[kind][name] = {
                "name": name,
                "value": value,
                "reason": reason,
                "source": {"name": spec.name, "arguments": spec.arguments},
                "evaluator_version": getattr(evaluator, "evaluator_version", None),
            }
    return {**run, **fresh, "evaluator_failures": []}

async def main(paths):
    written = []
    for source, out in zip(paths[::2], paths[1::2]):
        report = json.loads(Path(source).read_text(encoding="utf-8"))
        runs = []
        for run in report["cases"]:
            case = cases.get(run.get("source_case_name") or run["name"])
            runs.append(run if case is None else await rescore(run, case))
        # Report-level analyses summarize the old verdicts.
        report = {**report, "cases": runs, "analyses": [], "report_evaluator_failures": []}
        written.append((Path(out), json.dumps(report, indent=2, ensure_ascii=False, default=str)))
    for out, text in written:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(text, encoding="utf-8")

with contextlib.redirect_stdout(sys.stderr):
    asyncio.run(main(sys.argv[1:]))
`;

const UNSTAGED = new Set([".git", ".venv", "__pycache__", "node_modules", "reports"]);

/** Copies the working tree's suite into a directory, with the artifact as it stands at `ref`. */
async function stage(suite: string, ref: string | undefined, into: string): Promise<void> {
  await cp(suite, into, {
    recursive: true,
    filter: async (source) => {
      if (source === suite) {
        return true;
      }
      if (UNSTAGED.has(basename(source)) || relative(suite, source) === "runs") {
        return false;
      }
      const stat = await lstat(source);
      return stat.isFile() || stat.isDirectory() || stat.isSymbolicLink();
    },
  });
  if (ref === undefined) {
    return;
  }
  const shown = await $`git -C ${suite} show ${`${ref}:./${ARTIFACT}`}`.quiet().nothrow();
  if (shown.exitCode !== 0) {
    throw new Error(`Cannot read ${ARTIFACT} at ${ref}: ${shown.stderr.toString().trim()}`);
  }
  await Bun.write(join(into, ARTIFACT), shown.stdout);
}

/** Creates `<suite>/runs/<name>`, numbered when a run started in the same second has the name. */
async function claim(suite: string, name: string): Promise<string> {
  await mkdir(join(suite, "runs"), { recursive: true });
  for (let n = 1; ; n++) {
    const dir = join(suite, "runs", n === 1 ? name : `${name}-${n}`);
    try {
      await mkdir(dir);
      return dir;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
        throw error;
      }
    }
  }
}

/**
 * pydantic-evals: a run is a directory whose `reports/` holds one `EvaluationReport` per arm,
 * `with.json` and `without.json`.
 */
const adapter: Adapter = {
  name: "pydantic-evals",

  // The cases and evaluators always come from the working tree, so every ref is graded alike.
  async run(suiteArg, { ref, label, remove = [], args }) {
    if (remove.length > 0) {
      throw new Error(
        `Cannot remove ${remove.join(", ")}: ${ARTIFACT} is the whole artifact, and the without arm already runs without it`,
      );
    }
    // argparse also takes a shortened `--out`.
    if (args.some((arg) => /^--o(ut?)?(=|$)/.test(arg))) {
      throw new Error("The adapter sets --out, so it cannot be passed to run_evals.py");
    }
    const suite = resolve(suiteArg);
    const stamp = new Date()
      .toISOString()
      .replaceAll(":", "-")
      .replace(/\.\d+Z$/, "Z");
    const suffix = (label ?? ref)?.replaceAll("/", "-");
    const root = await mkdtemp(join(tmpdir(), "hill-climb-"));
    let output: string;
    let code: number;
    try {
      const staged = join(root, "suite");
      await stage(suite, ref, staged);
      output = await claim(suite, suffix === undefined ? stamp : `${stamp}-${suffix}`);
      const proc = Bun.spawn(
        [...PYTHON, "run_evals.py", "--out", join(output, "reports"), ...args],
        { cwd: staged, stdio: ["inherit", "inherit", "inherit"] },
      );
      code = await proc.exited;
    } finally {
      await rm(root, { recursive: true, force: true });
    }
    const missing = ARMS.filter((arm) => !existsSync(join(output, "reports", `${arm}.json`)));
    if (missing.length === ARMS.length) {
      await rm(output, { recursive: true, force: true });
      throw new Error(`run_evals.py exited ${code} and stored no report`);
    }
    if (code !== 0 || missing.length > 0) {
      const lost = missing.length > 0 ? ` without a report for ${missing.join(", ")}` : "";
      throw new Error(`run_evals.py exited ${code}${lost}, results in ${output}`);
    }
    // The script exits clean when a task or an evaluator raises, and records it in the report.
    const errors = [...eachRun(await read(output))].flatMap(([name, arm, n, r]) => {
      const threw = r.graders?.find((g) => g.explanation?.startsWith("grader threw"));
      const error = r.error ?? threw?.explanation;
      return error == null ? [] : [`  ${name}/${arm}/${n}: ${error}`];
    });
    if (errors.length > 0) {
      throw new Error(
        [
          `${errors.length} runs errored, and compare.ts leaves them out, results in ${output}:`,
          ...errors,
        ].join("\n"),
      );
    }
    return output;
  },

  read,

  async tags(suite) {
    const tags = JSON.parse(await python(suite, TAGS)) as Record<string, string[]>;
    return new Map(Object.entries(tags));
  },

  async rescore(suite, path) {
    const { dir } = locate(path);
    const out = join(dirname(dir), `${basename(dir)}-regraded`);
    const pairs = storedArms(path).flatMap(([arm, file]) => [
      file,
      join(out, "reports", `${arm}.json`),
    ]);
    // An earlier re-score may hold an arm this run lacks.
    await rm(join(out, "reports"), { recursive: true, force: true });
    await python(suite, RESCORE, pairs);
    const verdicts = (run: LoadedRun) => new Map(run.graders?.map((g) => [g.name, g.passed]));
    const before = new Map(
      [...eachRun(await read(path))].map(([name, arm, n, run]) => [
        `${name}-${arm}-${n}`,
        verdicts(run),
      ]),
    );
    const flips = [...eachRun(await read(out))].flatMap(([name, arm, n, run]): Flip[] => {
      const id = `${name}-${arm}-${n}`;
      const was = before.get(id) ?? new Map<string, boolean>();
      const now = verdicts(run);
      return [...new Set([...was.keys(), ...now.keys()])]
        .filter((grader) => was.get(grader) !== now.get(grader))
        .map((grader) => ({ grader: `${name}/${grader}`, run: id, passed: now.get(grader) }));
    });
    return { path: out, flips };
  },

  // A report keeps each run's output and no messages. The agent has no tools, so no calls is
  // accurate. If it gains some, `run_evals.py` has to store the calls for this to read.
  async traces(path) {
    const cells = new Map<string, Transcript[]>();
    for (const [name, arms] of await entries(path)) {
      for (const [arm, runs] of arms) {
        cells.set(
          `${name}/${arm}`,
          runs.map((e) => ({ reply: e.ok ? replyOf(e.run.output) : undefined, calls: [] })),
        );
      }
    }
    return cells;
  },

  label: (path) => basename(locate(path).dir),
};

export default adapter;
