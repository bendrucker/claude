import { join } from "node:path";
import { isCleanTree } from "../../../apply/branch";
import { color } from "../../../apply/report";
import { collectDiff, collectRepo, resolveMrSource } from "../../../detection/collect";
import type { CollectedComment, CollectOptions, MrSource } from "../../../detection/collect";
import { densityWeights } from "../../../detection/density";
import type { ScoredFile } from "../../../detection/density";
import type { DiffOptions } from "../../../detection/diff";
import { MIN_JUDGED, readHistory, shapeWeight, shapeWeights } from "../../../detection/history";
import type { AuditHistory } from "../../../detection/history";
import { rankCommentsWeighted } from "../../../detection/rank";
import type { SortKey } from "../../../detection/rank";
import type { JudgeAdapter } from "../../../judge/adapter";
import { buildJob, DEFAULT_JOB_BASE, writeJob } from "../../../judge/job";
import type { BuildJobOptions, WrittenJob } from "../../../judge/job";
import { AuditError } from "./io";
import type { AuditIo } from "./io";

/**
 * Fixed token cost of one judging agent beyond its comment payload: the Claude
 * Code system prompt and tool schemas (~15k), the rubric read (~2.5k), and the
 * multi-turn read/write/output cycle. The preflight estimate is the number the
 * user consents to, so it must include this cost; overhead dominates payload
 * at the default shard size.
 */
const AGENT_OVERHEAD_TOKENS = 25_000;

export interface PreflightOptions {
  /** Diff scope: comments introduced vs the merge-base with this ref. */
  base?: string | undefined;
  /** Diff scope: comments introduced by a GitLab merge request (iid). */
  mr?: string | undefined;
  /** Repo scope: every tracked code file's comments. */
  all: boolean;
  pathGlobs?: string[] | undefined;
  sort: SortKey;
  limit?: number | undefined;
  shardSize?: number | undefined;
  fix: boolean;
  /** Where job dirs land. Defaults to the content-keyed dir under the OS tmpdir. */
  jobBase?: string | undefined;
}

export interface PreflightDeps {
  io: AuditIo;
  judge: JudgeAdapter;
}

function preview(text: string): string {
  const firstLine = text.split("\n")[0] ?? "";
  return firstLine.length > 64 ? `${firstLine.slice(0, 61)}...` : firstLine;
}

/**
 * Shapes past the threshold report the rate they steer by. Shapes under it
 * report their pair count, so a shape's evidence is visible while it builds
 * rather than appearing the run it starts to matter.
 */
export function describeHistory(history: AuditHistory): string | null {
  if (history.judged === 0) {
    return null;
  }
  const rate = `${Math.round((history.actioned / history.judged) * 100)}%`;
  const parts = [
    `History: ${history.actioned}/${history.judged} judged comments actioned across ${history.runs} runs (${rate}).`,
  ];

  const steering = history.shapes.filter((shape) => shape.judged >= MIN_JUDGED);
  if (steering.length > 0) {
    const rates = steering.map(
      (shape) =>
        `${shape.shape} ${Math.round((shape.actioned / shape.judged) * 100)}% of ${shape.judged}`,
    );
    parts.push(`Steering: ${rates.join(", ")}.`);
  }

  const building = history.shapes.filter((shape) => shape.judged < MIN_JUDGED);
  if (building.length > 0) {
    const counts = building.map((shape) => `${shape.shape} ${shape.judged}`);
    parts.push(`Under the ${MIN_JUDGED} pairs that steer ranking: ${counts.join(", ")}.`);
  }

  return parts.join(" ");
}

async function collect(
  options: PreflightOptions,
  onFileDensity: (file: ScoredFile) => void,
): Promise<CollectedComment[]> {
  const scope: CollectOptions = { onFileDensity };
  if (options.pathGlobs) {
    scope.pathGlobs = options.pathGlobs;
  }
  if (options.all) {
    if (!(await isCleanTree())) {
      throw new AuditError(
        "Working tree is not clean. --all reads the working tree but applies from HEAD. Commit or stash first.",
      );
    }
    return collectRepo(scope);
  }
  const diff: DiffOptions = {};
  if (options.base != null && options.base !== "") {
    diff.base = options.base;
  }
  if (options.mr != null && options.mr !== "") {
    diff.mr = options.mr;
  }
  let mrSource: MrSource | null = null;
  if (diff.mr != null) {
    mrSource = await resolveMrSource(diff.mr);
    if (!mrSource) {
      throw new AuditError("Could not resolve the merge request's source ref via glab.");
    }
  }
  return collectDiff(diff, mrSource, scope);
}

/**
 * Collect and rank the in-scope comments, materialize the judging job on disk,
 * print the cost summary, and hand the job to the judge. Returns the written job,
 * or null when nothing was in scope. Runs from the repo root.
 */
export async function preflight(
  options: PreflightOptions,
  deps: PreflightDeps,
): Promise<WrittenJob | null> {
  const { io, judge } = deps;

  // Per-file added-line density, gathered while collect has each file's
  // content in hand, weights the ranking so the shard budget lands on the
  // heaviest files first.
  const densities: ScoredFile[] = [];
  // Past runs left (features, verdict) pairs in the job base. Their action rate
  // per comment shape is a measured prior the intrinsic score cannot see: two
  // comments of the same length rank apart when the judge has been acting on
  // one's shape and keeping the other's. Reading them neither feeds nor reads
  // the collect walk, and this run's own job dir lands later, so the two walks
  // overlap.
  const [comments, history] = await Promise.all([
    collect(options, (file) => {
      densities.push(file);
    }),
    readHistory(options.jobBase ?? DEFAULT_JOB_BASE),
  ]);
  const weights = shapeWeights(history);
  const ranked = rankCommentsWeighted(
    comments,
    densityWeights(densities),
    options.sort,
    (comment) => shapeWeight(comment.features, weights),
  );
  const limited = typeof options.limit === "number" ? ranked.slice(0, options.limit) : ranked;
  if (limited.length === 0) {
    io.log(color.dim("No comments to judge."));
    return null;
  }

  const jobOptions: BuildJobOptions = { fix: options.fix };
  if (options.shardSize != null && options.shardSize !== 0) {
    jobOptions.shardSize = options.shardSize;
  }
  const descriptor = await buildJob(limited, jobOptions);
  const written = await writeJob(descriptor, options.jobBase);
  // An --mr job records comment text from the remote MR ref, but apply trims
  // the local tree from HEAD. Persist the scope so apply can refuse to branch
  // off a local checkout that would read every comment as drift.
  await Bun.write(join(written.jobDir, "scope.json"), JSON.stringify({ mr: options.mr ?? null }));

  // Deterministic features per judged comment, keyed by the same id the
  // verdicts use. Each run leaves a (features, verdict) pair in its job dir,
  // which is what `readHistory` reads back to weight the ranking above.
  const features = Object.fromEntries(
    limited.map((c) => [
      c.id,
      { path: c.path, startLine: c.startLine, provenance: c.provenance ?? null, ...c.features },
    ]),
  );
  await Bun.write(join(written.jobDir, "features.json"), JSON.stringify(features, null, 2));

  const fileCount = new Set(limited.map((c) => c.path)).size;
  const payloadTokens = Math.ceil(
    limited.reduce((sum, c) => sum + c.text.length + c.context.length, 0) / 4,
  );
  const tokens = payloadTokens + written.shardCount * AGENT_OVERHEAD_TOKENS;

  io.log(
    color.bold(
      `${limited.length} comments / ${fileCount} files / ~${written.shardCount} agents / ~${tokens} tokens (rough)`,
    ),
  );
  for (const c of limited.slice(0, 10)) {
    io.log(
      `  ${color.dim(String(c.score.score).padStart(5))}  ${c.path}:${c.startLine}  ${preview(c.text)}`,
    );
  }
  const evidence = describeHistory(history);
  if (evidence !== null) {
    io.log(color.dim(evidence));
  }
  io.log("");

  await judge(written);
  return written;
}
