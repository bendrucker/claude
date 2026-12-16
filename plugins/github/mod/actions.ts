import type { EngineInterface } from "claude-code";
import { parsePrUrl } from "./discover.ts";
import type { PrRef } from "./discover.ts";
import type { Snapshot } from "./snapshot.ts";
import { OCT } from "./status.ts";
import type { Part } from "./status.ts";

export type Action = "merge" | "rerun";

/** A merge press merges at once, enables auto-merge, or adds the PR to the merge queue. */
export type MergeMode = "now" | "auto" | "queue";

/** A second merge press within this many ms merges. A later one arms again. */
export const ARM_MS = 10_000;

const METHODS = ["--squash", "--merge", "--rebase"] as const;

// A cancelled run is left to the person to re-run.
const RERUNNABLE = new Set(["failure", "timed_out", "startup_failure"]);

/** What a merge press would do, or undefined when nothing it does could succeed. */
export function mergeModeOf(
  s: Pick<Snapshot, "state" | "block" | "phase" | "reviewDecision" | "merging">,
): MergeMode | undefined {
  if (s.state !== "OPEN" || s.block === "conflict" || s.merging.kind !== "none") {
    return undefined;
  }
  if (s.phase === "failing" || s.reviewDecision === "CHANGES_REQUESTED") {
    return undefined;
  }
  if (s.merging.hasQueue) {
    return "queue";
  }
  const isReady =
    s.phase !== "pending" && s.block !== "behind" && s.reviewDecision !== "REVIEW_REQUIRED";
  return isReady ? "now" : "auto";
}

export const canRerun = (s: Snapshot): boolean => s.state === "OPEN" && s.failed.length > 0;

const VERBS: Record<MergeMode, string> = { now: "merge", auto: "auto-merge", queue: "queue" };

/** Labels the merge button with its verb, the PR number when there is room, and `confirm` once armed. */
export function mergeLabel(
  s: Snapshot,
  mode: MergeMode,
  isArmed: boolean,
  isNarrow: boolean,
): string {
  const verb = VERBS[mode];
  const target = isNarrow ? "" : ` #${s.pr}`;
  return isArmed ? `confirm ${verb}${target}` : `${verb}${target}`;
}

/** The first merge method the repository allows, from `allow_squash_merge`, `_merge_commit`, `_rebase_merge` lines. */
export function methodFlagOf(stdout: string): string | undefined {
  const allowed = stdout.trim().split("\n");
  return METHODS.find((_, index) => allowed[index] === "true");
}

/** `gh run list` output as `<id>\t<conclusion>` lines, kept to the failed ones. */
export function rerunIdsOf(stdout: string): string[] {
  return stdout
    .trim()
    .split("\n")
    .map((line) => line.split("\t"))
    .flatMap(([id, conclusion]) =>
      id !== undefined && /^\d+$/.test(id) && RERUNNABLE.has(conclusion ?? "") ? [id] : [],
    );
}

const repoOf = (ref: PrRef) => `${ref.host}/${ref.owner}/${ref.repo}`;

function refOf(s: Snapshot): PrRef {
  const ref = parsePrUrl(s.url);
  if (ref === undefined) {
    throw new Error(`not a pull request: ${s.url}`);
  }
  return ref;
}

async function gh($: EngineInterface, argv: string[], cwd: string): Promise<string> {
  const result = await $.process.run(["gh", ...argv], { cwd, timeoutMs: 30_000 });
  if (result.exitCode === 0) {
    return result.stdout;
  }
  const line = result.stderr.trim().split("\n")[0] ?? "";
  throw new Error(line === "" ? `gh ${argv[0]} ${argv[1]} exited ${result.exitCode}` : line);
}

/** Merges, enables auto-merge, or queues the PR, and says which. */
export async function merge(
  $: EngineInterface,
  s: Snapshot,
  mode: MergeMode,
  cwd: string,
): Promise<Part> {
  const ref = refOf(s);
  const argv = ["pr", "merge", String(s.pr), "-R", repoOf(ref)];
  if (mode !== "queue") {
    const fields = ".allow_squash_merge,.allow_merge_commit,.allow_rebase_merge";
    const path = `repos/${ref.owner}/${ref.repo}`;
    const allowed = await gh($, ["api", path, "--hostname", ref.host, "--jq", fields], cwd);
    const method = methodFlagOf(allowed);
    if (method === undefined) {
      throw new Error(`${ref.owner}/${ref.repo} allows no merge method`);
    }
    argv.push(method);
  }
  if (mode === "auto") {
    argv.push("--auto");
  }
  await gh($, argv, cwd);
  const done = { now: "merged", auto: "auto-merge on for", queue: "queued" }[mode];
  return { text: `${OCT.gitMerge} ${done} #${s.pr}`, tone: "merged" };
}

/** Re-runs the failed jobs of every failed Actions run on the PR's head. */
export async function rerunFailed($: EngineInterface, s: Snapshot, cwd: string): Promise<Part> {
  const repo = repoOf(refOf(s));
  const list = ["run", "list", "-R", repo, "--commit", s.head, "--json", "databaseId,conclusion"];
  const ids = rerunIdsOf(
    await gh($, [...list, "--jq", String.raw`.[] | "\(.databaseId)\t\(.conclusion)"`], cwd),
  );
  if (ids.length === 0) {
    return {
      text: `${OCT.alert} no failed Actions runs on ${s.head.slice(0, 7)}`,
      tone: "warning",
    };
  }
  await Promise.all(ids.map((id) => gh($, ["run", "rerun", id, "--failed", "-R", repo], cwd)));
  const runs = ids.length === 1 ? "run" : "runs";
  return { text: `${OCT.dotFill} re-running ${ids.length} failed ${runs}`, tone: "warning" };
}
