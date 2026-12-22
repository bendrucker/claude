/**
 * Climb adapter for this pydantic-evals suite.
 *
 * A stored result is a directory holding `with.json` and `without.json`, one serialized
 * `EvaluationReport` each, as `run_evals.py --out` writes them.
 *
 * Only type imports from `./evals`, so reading a result needs nothing installed.
 */
import { cp, lstat, mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { $ } from "bun";
import type { Adapter, Transcript } from "./evals/adapter";

const ARMS = ["with", "without"] as const;
type Arm = (typeof ARMS)[number];

/** The suite's artifact under test. */
const ARTIFACT = "prompt.txt";

const UV = ["uv", "run", "--with", "pydantic-evals", "--with", "pydantic-ai", "python"];

/** Suite entries a run doesn't need. Dot entries are skipped too. */
const UNSTAGED = new Set(["reports", "runs", "node_modules", "__pycache__"]);

interface ReportCase {
  name: string;
  /** The case's own name when repeated, where `name` carries an ` [n/m]` suffix. */
  source_case_name?: string | null;
}

interface Success extends ReportCase {
  output: unknown;
  metrics: Record<string, number>;
  assertions: Record<string, { value: boolean }>;
  scores: Record<string, unknown>;
  labels: Record<string, unknown>;
  task_duration: number;
  evaluator_failures?: { name: string; error_message: string }[];
}

/** A case whose task raised, so nothing was graded. */
interface Failure extends ReportCase {
  error_message: string;
}

interface Report {
  cases: Success[];
  failures?: Failure[];
}

interface StoredRun {
  case: string;
  arm: Arm;
  n: number;
  success?: Success;
  failure?: Failure;
}

const TAGS = `
import json
from cases import dataset

print(json.dumps({c.name: (c.metadata or {}).get("tags", []) for c in dataset.cases}))
`;

// Replays each stored output as the task, so the current evaluators grade it and no model runs.
const RESCORE = `
import json, sys
from pathlib import Path

from pydantic import TypeAdapter
from pydantic_evals import Dataset
from pydantic_evals.dataset import increment_eval_metric, set_eval_attribute
from pydantic_evals.reporting import EvaluationReport

from cases import dataset

# These call a model or read the original session's timing or spans, so their verdicts are kept.
KEEP = {"LLMJudge", "MaxDuration", "HasMatchingSpan"}

source, out = Path(sys.argv[1]), Path(sys.argv[2])
cases = {c.name: c for c in dataset.cases}


def split(evaluators):
    kept = {type(e).__name__ for e in evaluators} & KEEP
    return [e for e in evaluators if type(e).__name__ not in KEEP], kept


def rescore(stored):
    case = cases.get(stored.get("source_case_name") or stored["name"])
    # A case gone from the suite would otherwise drop every grader.
    if case is None:
        return
    shared, kept_shared = split(dataset.evaluators)
    own, kept_own = split(case.evaluators)
    kept = kept_shared | kept_own

    def replay(_inputs):
        for name, value in stored["metrics"].items():
            increment_eval_metric(name, value)
        for name, value in stored["attributes"].items():
            set_eval_attribute(name, value)
        return stored["output"]

    case_copy = type(case)(
        name=case.name,
        inputs=case.inputs,
        metadata=case.metadata,
        expected_output=case.expected_output,
        evaluators=own,
    )
    one = Dataset(name=dataset.name, cases=[case_copy], evaluators=shared)
    report = one.evaluate_sync(replay, progress=False)
    if report.failures:
        raise RuntimeError(f"{stored['name']}: {report.failures[0].error_message}")
    fresh = TypeAdapter(EvaluationReport).dump_python(report, mode="json")["cases"][0]
    for field in ("assertions", "scores", "labels"):
        recorded = {k: v for k, v in stored[field].items() if v["source"]["name"] in kept}
        stored[field] = {**fresh[field], **recorded}
    stored["evaluator_failures"] = fresh["evaluator_failures"]


out.mkdir(parents=True, exist_ok=True)
for arm in ("with", "without"):
    data = json.loads((source / f"{arm}.json").read_text())
    for stored in data["cases"]:
        rescore(stored)
    (out / f"{arm}.json").write_text(json.dumps(data, indent=2))
`;

/** A result directory, from itself or a report file inside it. */
const resultDir = (path: string) => resolve(path.endsWith(".json") ? dirname(path) : path);

/** Every run in a stored result. `n` comes from the repeat suffix, so a failure keeps its slot. */
async function storedRuns(path: string): Promise<StoredRun[]> {
  const dir = resultDir(path);
  const perArm = await Promise.all(
    ARMS.map(async (arm) => {
      const report: Report = await Bun.file(join(dir, `${arm}.json`)).json();
      const ref = (c: ReportCase) => ({
        case: c.source_case_name ?? c.name,
        arm,
        n: c.source_case_name == null ? 0 : Number(/\[(\d+)\/\d+\]$/.exec(c.name)?.[1] ?? 1) - 1,
      });
      return [
        ...report.cases.map((success): StoredRun => ({ ...ref(success), success })),
        ...(report.failures ?? []).map((failure): StoredRun => ({ ...ref(failure), failure })),
      ];
    }),
  );
  return perArm.flat();
}

const text = (output: unknown) => (typeof output === "string" ? output : JSON.stringify(output));

function toRun({ case: name, arm, n, success, failure }: StoredRun) {
  if (success === undefined) {
    return { score: null, graders: [], error: failure?.error_message ?? "task failed" };
  }
  // A numeric score or a label has no pass or fail, and dropping one would hide a grader.
  const unsupported = Object.keys({ ...success.scores, ...success.labels });
  if (unsupported.length > 0) {
    throw new Error(
      `${name}/${arm}/${n}: ${unsupported.join(", ")} returned a score or label, ` +
        "and this adapter reads only boolean assertions",
    );
  }
  const graders = Object.entries(success.assertions).map(([grader, a]) => ({
    name: grader,
    passed: a.value,
  }));
  const broken = success.evaluator_failures?.[0];
  return {
    score: graders.length > 0 ? graders.filter((g) => g.passed).length / graders.length : null,
    graders,
    error: broken && `evaluator ${broken.name} failed: ${broken.error_message}`,
    // Present only when the run was instrumented.
    costUsd: success.metrics.cost,
    turns: success.metrics.requests,
  };
}

const adapter: Adapter = {
  name: "pydantic-evals",

  async run(suiteArg, { ref, label, remove, args }) {
    if (remove !== undefined && remove.length > 0) {
      throw new Error(`--remove is unsupported: the only artifact is ${ARTIFACT}, not a plugin tree`);
    }
    const suite = resolve(suiteArg);
    const stamp = new Date().toISOString().replaceAll(":", "-").replace(".", "-");
    const suffix = (label ?? ref)?.replaceAll("/", "-");
    const out = join(suite, "reports", suffix === undefined ? stamp : `${stamp}-${suffix}`);
    const staged = await mkdtemp(join(tmpdir(), "pydantic-climb-"));
    try {
      // A copy, so reading the artifact at a ref leaves the working tree alone.
      await cp(suite, staged, {
        recursive: true,
        filter: async (from) => {
          if (resolve(from) === suite) {
            return true;
          }
          const file = basename(from);
          const stat = await lstat(from);
          return (
            !file.startsWith(".") && !UNSTAGED.has(file) && (stat.isFile() || stat.isDirectory())
          );
        },
      });
      if (ref !== undefined) {
        const prompt = await $`git -C ${suite} show ${`${ref}:./${ARTIFACT}`}`.quiet().text();
        await Bun.write(join(staged, ARTIFACT), prompt);
      }
      await mkdir(out, { recursive: true });
      // `--out` goes last so a passed-through one can't move the result.
      await $`${UV} run_evals.py ${args} --out ${out}`.cwd(staged);
    } finally {
      await rm(staged, { recursive: true, force: true });
    }
    // run_evals.py exits 0 when tasks or evaluators raise.
    const errored = (await storedRuns(out)).flatMap((r) => {
      const error = toRun(r).error;
      return error ? [`  ${r.case}/${r.arm}/${r.n}: ${error}`] : [];
    });
    if (errored.length > 0) {
      throw new Error(
        [`${errored.length} runs errored, and compare.ts leaves them out of ${out}:`, ...errored]
          .join("\n"),
      );
    }
    return out;
  },

  async read(path) {
    const cases = new Map<string, Record<string, ReturnType<typeof toRun>[]>>();
    const measured: Awaited<ReturnType<Adapter["read"]>>["measured"] = new Map();
    for (const stored of await storedRuns(path)) {
      const { case: name, arm, n, success } = stored;
      const arms = cases.get(name) ?? {};
      (arms[arm] ??= [])[n] = toRun(stored);
      cases.set(name, arms);

      const key = `${name}/${arm}`;
      const runs = measured.get(key) ?? [];
      runs[n] =
        success === undefined
          ? {}
          : {
              words: text(success.output).split(/\s+/).filter(Boolean).length,
              seconds: success.task_duration,
              turns: success.metrics.requests,
              tokens: success.metrics.output_tokens,
              cost: success.metrics.cost,
            };
      measured.set(key, runs);
    }
    return { result: { cases: [...cases].map(([name, arms]) => ({ name, arms })) }, measured };
  },

  async tags(suite) {
    const out = await $`${UV} -c ${TAGS}`.cwd(resolve(suite)).text();
    const tags: Record<string, string[]> = JSON.parse(out.trim().split("\n").at(-1) ?? "");
    return new Map(Object.entries(tags));
  },

  async rescore(suite, path) {
    const dir = resultDir(path);
    const out = `${dir}-regraded`;
    await $`${UV} -c ${RESCORE} ${dir} ${out}`.cwd(resolve(suite));
    const verdicts = async (result: string) =>
      new Map(
        (await storedRuns(result)).map((r) => [
          `${r.case}-${r.arm}-${r.n}`,
          { case: r.case, graders: new Map(toRun(r).graders.map((g) => [g.name, g.passed])) },
        ]),
      );
    const [before, after] = await Promise.all([verdicts(dir), verdicts(out)]);
    const flips = [...before].flatMap(([run, old]) => {
      const now = after.get(run)?.graders ?? new Map<string, boolean>();
      return [...new Set([...old.graders.keys(), ...now.keys()])]
        .filter((name) => old.graders.get(name) !== now.get(name))
        .map((name) => ({ grader: `${old.case}/${name}`, run, passed: now.get(name) }));
    });
    return { path: out, flips };
  },

  // The reports store no tool calls. The agent in run_evals.py registers no tools, so `calls`
  // is empty. If it gains tools, these counts read zero until it records them.
  async traces(path) {
    const cells = new Map<string, Transcript[]>();
    for (const { case: name, arm, n, success } of await storedRuns(path)) {
      const key = `${name}/${arm}`;
      const runs = cells.get(key) ?? [];
      runs[n] = { reply: success && text(success.output), calls: [] };
      cells.set(key, runs);
    }
    return cells;
  },
};

export default adapter;
