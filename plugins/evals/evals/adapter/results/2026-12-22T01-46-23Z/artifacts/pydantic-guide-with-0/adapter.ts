/**
 * Climb adapter for this repo's pydantic-evals suite.
 *
 * A stored result is a directory holding `with.json` and `without.json`, each a serialized
 * `EvaluationReport`. Every operation also accepts one of those files, or a directory with a
 * `reports/` child such as `runs/seen`.
 */
import { existsSync, mkdtempSync, statSync } from "node:fs";
import { copyFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import type { Adapter, Transcript } from "./evals/adapter";
import type { Loaded } from "./evals/column";
import type { Flip } from "./evals/regrade";

const ARMS = ["with", "without"] as const;
type Arm = (typeof ARMS)[number];

/** The system prompt, which is the artifact under test. */
const ARTIFACT = "prompt.txt";
const PYTHON = ["uv", "run", "--with", "pydantic-evals", "--with", "pydantic-ai", "python"];

interface ReportCase {
  name: string;
  source_case_name?: string | null;
  output: unknown;
  metrics: Record<string, number>;
  assertions: Record<string, { value: boolean; reason: string | null }>;
  scores: Record<string, unknown>;
  labels: Record<string, unknown>;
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
  failures?: ReportFailure[];
}

/** One run of a case: a completed one, or one whose task raised. */
type Entry = { done: ReportCase } | { failed: ReportFailure };

function resultDir(path: string): string {
  let dir = resolve(path);
  if (existsSync(dir) && statSync(dir).isFile()) {
    dir = dirname(dir);
  }
  const holds = (d: string) => ARMS.every((arm) => existsSync(join(d, `${arm}.json`)));
  const found = [dir, join(dir, "reports")].find(holds);
  if (found === undefined) {
    throw new Error(`${path} holds no with.json and without.json pair`);
  }
  return found;
}

/** Each case's runs on each arm, in repeat order. */
async function load(path: string): Promise<Map<string, Record<Arm, Entry[]>>> {
  const dir = resultDir(path);
  const cases = new Map<string, Record<Arm, Entry[]>>();
  for (const arm of ARMS) {
    const report: Report = await Bun.file(join(dir, `${arm}.json`)).json();
    const entries: [ReportCase | ReportFailure, Entry][] = [
      ...report.cases.map((c): [ReportCase, Entry] => [c, { done: c }]),
      ...(report.failures ?? []).map((f): [ReportFailure, Entry] => [f, { failed: f }]),
    ];
    // Repeated runs are named `<case> [k/n]`, and failures sit in a separate list.
    const repeat = (name: string) => Number(/\[(\d+)\/\d+\]$/.exec(name)?.[1] ?? 1);
    entries.sort(([a], [b]) => repeat(a.name) - repeat(b.name));
    for (const [item, entry] of entries) {
      const name = item.source_case_name ?? item.name;
      const arms = cases.get(name) ?? { with: [], without: [] };
      arms[arm].push(entry);
      cases.set(name, arms);
    }
  }
  return cases;
}

const replyOf = (output: unknown) =>
  typeof output === "string" ? output : JSON.stringify(output);

function toRun(entry: Entry) {
  if ("failed" in entry) {
    return { score: null, graders: [], error: entry.failed.error_message };
  }
  const c = entry.done;
  // Only assertions carry a pass or fail. Dropping the others would hide an evaluator.
  const unsupported = [...Object.keys(c.scores), ...Object.keys(c.labels)];
  if (unsupported.length > 0) {
    throw new Error(
      `${c.name}: ${unsupported.join(", ")} returned a score or label, which has no pass or fail`,
    );
  }
  const graders = Object.entries(c.assertions).map(([name, a]) => ({
    name,
    passed: a.value,
    explanation: a.reason,
  }));
  const threw = (c.evaluator_failures ?? []).map((f) => `${f.name}: ${f.error_message}`);
  const passed = graders.filter((g) => g.passed).length;
  return {
    score: graders.length > 0 ? passed / graders.length : null,
    graders,
    error: threw.length > 0 ? `grader threw: ${threw.join("; ")}` : null,
    // pydantic-evals records these only when the run is instrumented.
    costUsd: c.metrics.cost,
    turns: c.metrics.requests,
  };
}

function measure(entry: Entry) {
  if ("failed" in entry) {
    return {};
  }
  const { output, task_duration, metrics } = entry.done;
  return {
    words: replyOf(output).split(/\s+/).filter(Boolean).length,
    seconds: task_duration,
    turns: metrics.requests,
    tokens: metrics.output_tokens,
    cost: metrics.cost,
  };
}

async function read(path: string): Promise<Loaded> {
  const measured: Loaded["measured"] = new Map();
  const cases = [...(await load(path))].map(([name, arms]) => {
    for (const arm of ARMS) {
      measured.set(`${name}/${arm}`, arms[arm].map(measure));
    }
    return { name, arms: { with: arms.with.map(toRun), without: arms.without.map(toRun) } };
  });
  return { result: { cases }, measured };
}

/** Runs a Python snippet inside the suite, so it imports the working tree's cases. */
async function python(suite: string, code: string, args: string[] = []): Promise<string> {
  const proc = Bun.spawn([...PYTHON, "-c", code, ...args], {
    cwd: resolve(suite),
    stdout: "pipe",
    stderr: "inherit",
  });
  const [out, status] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
  if (status !== 0) {
    throw new Error(`python exited ${status} in ${suite}`);
  }
  return out;
}

const TAGS = `
import json
from cases import dataset
print(json.dumps({c.name: (c.metadata or {}).get("tags", []) for c in dataset.cases}))
`;

/**
 * Re-evaluates recorded outputs: the task hands back the stored reply, so no model is called.
 * Evaluators that judge with a model or read the original execution keep their recorded verdict.
 * A custom evaluator that reads duration, metrics, or spans would see the replay's values.
 */
const RESCORE = `
import json, sys
from pathlib import Path
from pydantic import TypeAdapter
from pydantic_evals import Case, Dataset
from pydantic_evals.reporting import EvaluationReport
from cases import dataset

KEEP = {"LLMJudge", "MaxDuration", "HasMatchingSpan"}
source, out = Path(sys.argv[1]), Path(sys.argv[2])
current = {c.name: c for c in dataset.cases}
replayable = lambda evaluators: [e for e in evaluators if e.get_serialization_name() not in KEEP]
kept = lambda item: item["source"]["name"] in KEEP

for arm in ("with", "without"):
    report = json.loads((source / f"{arm}.json").read_text())
    for run in report["cases"]:
        case = current.get(run.get("source_case_name") or run["name"])
        if case is None:
            continue
        single = Dataset(
            name=dataset.name,
            cases=[Case(name=case.name, inputs=case.inputs, metadata=case.metadata,
                        expected_output=case.expected_output,
                        evaluators=replayable(case.evaluators))],
            evaluators=replayable(dataset.evaluators),
        )

        async def task(_, output=run["output"]):
            return output

        replay = single.evaluate_sync(task, progress=False)
        dumped = TypeAdapter(EvaluationReport).dump_python(replay, mode="json")
        if dumped["failures"]:
            sys.exit(f"{run['name']}: {dumped['failures'][0]['error_message']}")
        fresh = dumped["cases"][0]
        for field in ("assertions", "scores", "labels"):
            run[field] = {**{k: v for k, v in run[field].items() if kept(v)}, **fresh[field]}
        run["evaluator_failures"] = [
            f for f in run.get("evaluator_failures", []) if kept(f)
        ] + fresh.get("evaluator_failures", [])
    (out / f"{arm}.json").write_text(json.dumps(report, indent=2))
`;

const adapter: Adapter = {
  name: "pydantic-evals",

  async run(suite, { ref, label, remove, args }) {
    if (remove !== undefined && remove.length > 0) {
      throw new Error(`--remove is unsupported: the artifact is the single file ${ARTIFACT}`);
    }
    if (args.some((a) => a === "--out" || a.startsWith("--out="))) {
      throw new Error("the adapter sets --out");
    }
    const root = resolve(suite);
    const stamp = new Date().toISOString().replaceAll(":", "-");
    const suffix = label ?? ref;
    const name = suffix === undefined ? stamp : `${stamp}-${suffix.replaceAll("/", "-")}`;
    const out = join(root, "reports", name);

    // The script reads prompt.txt from the working directory and imports cases.py from its own,
    // so a staged directory swaps the prompt while the cases stay the working tree's.
    const stage = mkdtempSync(join(tmpdir(), "climb-"));
    try {
      if (ref === undefined) {
        await copyFile(join(root, ARTIFACT), join(stage, ARTIFACT));
      } else {
        const git = Bun.spawn(["git", "show", `${ref}:./${ARTIFACT}`], {
          cwd: root,
          stdout: "pipe",
          stderr: "inherit",
        });
        const [text, status] = await Promise.all([new Response(git.stdout).bytes(), git.exited]);
        if (status !== 0) {
          throw new Error(`cannot read ${ARTIFACT} at ${ref}`);
        }
        await Bun.write(join(stage, ARTIFACT), text);
      }
      const proc = Bun.spawn([...PYTHON, join(root, "run_evals.py"), "--out", out, ...args], {
        cwd: stage,
        stdio: ["inherit", "inherit", "inherit"],
      });
      const status = await proc.exited;
      if (status !== 0) {
        throw new Error(`run_evals.py exited ${status}, results in ${out}`);
      }
    } finally {
      await rm(stage, { recursive: true, force: true });
    }

    // pydantic-evals exits 0 when a task or evaluator raises, so check the reports.
    const { result } = await read(out);
    const errors = result.cases.flatMap((c) =>
      Object.entries(c.arms).flatMap(([arm, runs]) =>
        runs.flatMap((r, i) => (r.error ? [`  ${c.name}/${arm}/${i}: ${r.error}`] : [])),
      ),
    );
    if (errors.length > 0) {
      throw new Error(
        [`${errors.length} runs errored, and compare.ts leaves them out (${out}):`, ...errors].join(
          "\n",
        ),
      );
    }
    return out;
  },

  read,

  async tags(suite) {
    const out = await python(suite, TAGS);
    // The last line, in case importing the suite prints anything.
    const tags: Record<string, string[]> = JSON.parse(out.trim().split("\n").at(-1) ?? "");
    return new Map(Object.entries(tags));
  },

  async rescore(suite, path) {
    const source = resultDir(path);
    const out = `${source}-regraded`;
    await mkdir(out, { recursive: true });
    await python(suite, RESCORE, [source, out]);

    const before = new Map((await read(source)).result.cases.map((c) => [c.name, c.arms]));
    const flips: Flip[] = (await read(out)).result.cases.flatMap((c) =>
      Object.entries(c.arms).flatMap(([arm, runs]) =>
        runs.flatMap((run, i) => {
          const old = before.get(c.name)?.[arm]?.[i];
          const was = new Map(old?.graders?.map((g) => [g.name, g.passed]));
          const now = new Map(run.graders?.map((g) => [g.name, g.passed]));
          return [...new Set([...was.keys(), ...now.keys()])]
            .filter((grader) => was.get(grader) !== now.get(grader))
            .map((grader) => ({
              grader: `${c.name}/${grader}`,
              run: `${c.name}-${arm}-${i}`,
              passed: now.get(grader),
            }));
        }),
      ),
    );
    return { path: out, flips };
  },

  // The reports record no tool calls. run_evals.py gives its agent no tools, so there are none
  // to miss; adding tools to it would mean capturing their calls here.
  async traces(path) {
    const cells = new Map<string, Transcript[]>();
    for (const [name, arms] of await load(path)) {
      for (const arm of ARMS) {
        cells.set(
          `${name}/${arm}`,
          arms[arm].map((entry) => ({
            reply: "done" in entry ? replyOf(entry.done.output) : undefined,
            calls: [],
          })),
        );
      }
    }
    return cells;
  },

  label(path) {
    const dir = resultDir(path);
    // `reports` alone would name every column the same.
    return basename(dir) === "reports" ? basename(dirname(dir)) : basename(dir);
  },
};

export default adapter;
