import type { EngineInterface } from "claude-code";
import { FULL_EVERY_MS } from "./cadence.ts";
import type { Promoted } from "./decide.ts";
import { isOpen, snapshotOf } from "./snapshot.ts";
import type { Merging, Snapshot } from "./snapshot.ts";
import { emit } from "./tracking.ts";
import type { Feedback, Held, Polled, Tracked, Via, Watch, Where } from "./tracking.ts";
import {
  isMemberOf,
  parseApprovals,
  parseDiscussions,
  parseJobs,
  parseMembers,
  parseMerge,
  parseNotes,
  parseReviewers,
  parseUser,
  parseView,
} from "./view.ts";
import type { Job, MrView, Note, Reviewer } from "./view.ts";

// A failed GraphQL read is not retried for the same key until this has passed.
export const GRAPH_RETRY_MS = 5 * 60_000;

// Fallback default branches when origin/HEAD is unset.
const DEFAULT_BRANCHES = new Set(["main", "master"]);

export async function whereOf($: EngineInterface, t: Tracked): Promise<Where> {
  const cwd = await $.session.cwd();
  return { cwd, host: t.ref === undefined ? [] : ["--hostname", t.ref.host] };
}

const viewArgs = (t: Tracked, iid: number): string[] =>
  t.ref === undefined
    ? ["mr", "view", String(iid), "-F", "json"]
    : ["mr", "view", String(iid), "-R", `${t.ref.host}/${t.ref.projectPath}`, "-F", "json"];

async function isDefaultBranch($: EngineInterface, cwd: string, branch: string): Promise<boolean> {
  const origin = await $.process.run(
    ["git", "symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"],
    { cwd },
  );
  if (origin.exitCode !== 0) {
    return DEFAULT_BRANCHES.has(branch);
  }
  return origin.stdout.trim() === `origin/${branch}`;
}

const NO_MR = /no (open )?merge request/i;
// glab's answer in a checkout whose remotes are on another forge.
const FOREIGN = /none of the git remotes .* known GitLab host/i;

// glab resolves the host from the git remote, which covers self-managed instances.
async function glab($: EngineInterface, cwd: string, args: string[]): Promise<string> {
  const result = await $.process.run(["glab", ...args], { cwd, timeoutMs: 20_000 });
  if (result.exitCode === 0) {
    return result.stdout;
  }
  // glab opens its stderr with a styled ERROR banner line ahead of the cause.
  const line = result.stderr
    .split("\n")
    .map((text) => text.trim())
    .find((text) => text !== "" && text !== "ERROR");
  throw new Error(line ?? `glab exited ${result.exitCode}`);
}

function api($: EngineInterface, where: Where, args: string[]): Promise<string> {
  return glab($, where.cwd, ["api", ...where.host, ...args]);
}

function parsed<T>(value: T | undefined, source: string): T {
  if (value === undefined) {
    throw new Error(`${source} returned an unexpected shape`);
  }
  return value;
}

// glab mr view finds only an open MR by branch, so a tracked MR is re-read by IID
// to see it merge or close.
type Viewed = { kind: "view"; stdout: string } | { kind: "foreign" } | { kind: "none" };

async function viewMr(
  $: EngineInterface,
  t: Tracked,
  cwd: string,
  branch: string,
): Promise<Viewed> {
  try {
    return { kind: "view", stdout: await glab($, cwd, ["mr", "view", "-F", "json"]) };
  } catch (error) {
    if (error instanceof Error && FOREIGN.test(error.message)) {
      return { kind: "foreign" };
    }
    if (!(error instanceof Error && NO_MR.test(error.message))) {
      throw error;
    }
    if (t.snapshot === undefined || t.branch !== branch) {
      return { kind: "none" };
    }
    const stdout = await glab($, cwd, viewArgs(t, t.snapshot.mr));
    return { kind: "view", stdout };
  }
}

async function jobsOf($: EngineInterface, where: Where, projectId: number, pipeline: number) {
  const path = `projects/${projectId}/pipelines/${pipeline}/jobs?per_page=100`;
  const stdout = await api($, where, ["--paginate", "--output", "ndjson", path]);
  return parsed(parseJobs(stdout), "pipeline jobs");
}

async function feedbackOf(
  $: EngineInterface,
  where: Where,
  view: MrView,
  gate: string,
): Promise<Feedback> {
  const mr = `projects/${view.projectId}/merge_requests/${view.iid}`;
  const pipeline = view.pipeline;
  const [approvals, notes, discussions, jobs] = await Promise.all([
    api($, where, [`${mr}/approvals`]),
    api($, where, [`${mr}/notes?sort=desc&order_by=created_at&per_page=100`]),
    api($, where, ["--paginate", "--output", "ndjson", `${mr}/discussions?per_page=100`]),
    pipeline === null
      ? Promise.resolve<Job[]>([])
      : jobsOf($, where, pipeline.projectId, pipeline.id),
  ]);
  return {
    gate,
    approvals: parsed(parseApprovals(approvals), "MR approvals"),
    notes: parsed(parseNotes(notes), "MR notes"),
    discussions: parsed(parseDiscussions(discussions), "MR discussions"),
    jobs,
  };
}

const REVIEWERS_QUERY = `query($path: ID!, $iid: String!) {
  project(fullPath: $path) {
    mergeRequest(iid: $iid) {
      reviewers { nodes { username mergeRequestInteraction { reviewState } } }
    }
  }
}`;

const MERGE_QUERY = `query($path: ID!, $iid: String!) {
  project(fullPath: $path) {
    ciCdSettings { mergeTrainsEnabled }
    mergeRequest(iid: $iid) { autoMergeEnabled mergeTrainIndex }
  }
}`;

interface Graph<T> {
  query: string;
  event: string;
  parse: (stdout: string) => T | undefined;
  fallback: T;
}

const REVIEWERS: Graph<Reviewer[]> = {
  query: REVIEWERS_QUERY,
  event: "review.read",
  parse: parseReviewers,
  fallback: [],
};

const MERGING: Graph<Merging> = {
  query: MERGE_QUERY,
  event: "merge.read",
  parse: parseMerge,
  fallback: { kind: "none", hasQueue: false },
};

// A review, re-request, reviewer change, auto-merge, or train join leaves a note,
// so GraphQL state is refetched only when the newest note or the head changes.
// A train position can lag until then, as the MRs ahead merge. Only the footer
// reads it, so a failure keeps the last answer rather than failing the poll.
async function graphOf<T>(
  $: EngineInterface,
  where: Where,
  view: MrView,
  notes: Note[],
  graph: Graph<T>,
  held: Held<T>,
): Promise<T> {
  const key = `${view.projectId}/${view.iid} ${view.sha} ${Math.max(0, ...notes.map((n) => n.id))}`;
  if (held.key === key && held.value !== undefined) {
    return held.value;
  }
  const started = await $.clock.now();
  const isSameMr = held.key?.startsWith(`${view.projectId}/${view.iid} `) === true;
  const kept = () => (isSameMr && held.value !== undefined ? held.value : graph.fallback);
  if (held.failedKey === key && started - (held.failedAt ?? 0) < GRAPH_RETRY_MS) {
    return kept();
  }
  try {
    if (view.projectPath === "") {
      throw new Error("the MR view names no project path");
    }
    const argv = ["graphql", "-f", `query=${graph.query}`, "-f", `path=${view.projectPath}`];
    const stdout = await api($, where, [...argv, "-f", `iid=${view.iid}`]);
    const value = parsed(graph.parse(stdout), graph.event);
    emit($, graph.event, { mr: view.iid }, true, (await $.clock.now()) - started);
    held.key = key;
    held.value = value;
    held.failedKey = undefined;
    return value;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    emit($, graph.event, { mr: view.iid, error: message }, false, (await $.clock.now()) - started);
    held.failedKey = key;
    held.failedAt = started;
    return kept();
  }
}

async function meOf($: EngineInterface, watch: Watch, where: Where): Promise<string> {
  const host = where.host.join(" ");
  const known = watch.me.get(host);
  if (known !== undefined) {
    return known;
  }
  const me = parsed(parseUser(await api($, where, ["user"])), "glab api user");
  watch.me.set(host, me);
  return me;
}

// Every worktree of the repository shares one object store, so only a push from
// another clone or from GitLab itself leaves the head unknown here. Only exit 1
// means a missing object, so a failing git reads as known rather than crying push.
async function isKnown($: EngineInterface, cwd: string, sha: string): Promise<boolean> {
  const argv = ["git", "rev-parse", "--verify", "--quiet", `${sha}^{commit}`];
  const result = await $.process.run(argv, { cwd });
  return result.exitCode !== 1;
}

// A commit once present stays present, so only a new or missing head is checked
// again. An MR off the checkout's branch may live in another repository, so its
// pushes are never foreign.
async function isHeadKnownOf(
  $: EngineInterface,
  t: Tracked,
  cwd: string,
  sha: string,
): Promise<boolean> {
  if (!t.isBranch) {
    return true;
  }
  const prev = t.snapshot;
  if (prev?.head === sha && prev.isHeadKnown) {
    return true;
  }
  return isKnown($, cwd, sha);
}

type Located = { kind: "view"; stdout: string; branch: string | undefined } | Polled;

async function locate($: EngineInterface, t: Tracked, cwd: string): Promise<Located> {
  if (t.ref !== undefined) {
    return { kind: "view", stdout: await glab($, cwd, viewArgs(t, t.ref.iid)), branch: undefined };
  }
  const head = await $.process.run(["git", "rev-parse", "--abbrev-ref", "HEAD"], { cwd });
  const branch = head.stdout.trim();
  if (head.exitCode !== 0) {
    return { kind: "none", reason: "no git", branch };
  }
  if (branch === "HEAD") {
    return { kind: "none", reason: "detached", branch };
  }
  if (await isDefaultBranch($, cwd, branch)) {
    return { kind: "none", reason: "default branch", branch };
  }
  const viewed = await viewMr($, t, cwd, branch);
  if (viewed.kind === "none") {
    return { kind: "none", reason: "no mr", branch };
  }
  if (viewed.kind === "foreign") {
    return { kind: "none", reason: "not gitlab", branch };
  }
  return { kind: "view", stdout: viewed.stdout, branch };
}

export async function readMr(
  $: EngineInterface,
  watch: Watch,
  t: Tracked,
  now: number,
  isRetry = false,
): Promise<Polled> {
  const where = await whereOf($, t);
  const located = await locate($, t, where.cwd);
  if (located.kind !== "view") {
    return located;
  }
  const { branch } = located;
  const view = parsed(parseView(located.stdout), "glab mr view");
  const prev = t.snapshot;
  // A merged or closed MR changes nothing else the watch shows.
  if (
    prev?.mr === view.iid &&
    prev.projectId === view.projectId &&
    !isOpen(prev) &&
    view.state === prev.state
  ) {
    return { kind: "mr", snapshot: prev, branch, read: "hit" };
  }
  // A note, an approval, or a push moves updated_at, so while it and the pipeline
  // hold, the last approvals, notes, and jobs do too. A job can fail before its
  // pipeline does, so one with jobs still running is read in full.
  const gate = `${view.projectId}/${view.iid}@${view.updatedAt} ${view.pipeline?.id}:${view.pipeline?.status}`;
  const held = t.feedback;
  const isGated =
    held !== undefined &&
    view.updatedAt !== "" &&
    prev?.phase !== "pending" &&
    prev?.pending === 0 &&
    !t.isFullDue &&
    now - t.fullAt < FULL_EVERY_MS;
  const isCheap = isGated && held.gate === gate;
  const [feedback, me, isHeadKnown] = await Promise.all([
    isCheap ? held : feedbackOf($, where, view, gate),
    meOf($, watch, where),
    isHeadKnownOf($, t, where.cwd, view.sha),
  ]);
  const [reviewers, merging] = await Promise.all([
    graphOf($, where, view, feedback.notes, REVIEWERS, t.graphs.reviewers),
    graphOf($, where, view, feedback.notes, MERGING, t.graphs.merging),
  ]);
  const read = snapshotOf({
    view,
    ...feedback,
    reviewers,
    merging,
    me,
    isHeadKnown,
    noise: watch.noise,
    turns: [...watch.turns.values()],
  });
  // A deleted note can lower the newest id seen, which would re-admit older notes.
  const snapshot =
    prev?.mr === read.mr && prev.projectId === read.projectId
      ? { ...read, noteCursor: Math.max(prev.noteCursor, read.noteCursor) }
      : read;
  // The reads are not atomic, so approvals a push reset can look withdrawn on the
  // head read before it.
  if (
    !isRetry &&
    prev?.mr === snapshot.mr &&
    prev.head === snapshot.head &&
    prev.approvers.some((name) => !snapshot.approvers.includes(name))
  ) {
    const recheck = parsed(
      parseView(await glab($, where.cwd, viewArgs(t, view.iid))),
      "glab mr view",
    );
    if (recheck.sha !== view.sha) {
      return readMr($, watch, t, now, true);
    }
  }
  const via: Via = isGated ? "miss" : "full";
  return { kind: "mr", snapshot, branch, read: isCheap ? "hit" : via, feedback };
}

// A failed read leaves the author unquoted and uncached. The next send asks again.
async function isMember(
  $: EngineInterface,
  watch: Watch,
  where: Where,
  projectId: number,
  username: string,
): Promise<boolean> {
  const key = `${where.host.join(" ")}${projectId}/${username.toLowerCase()}`;
  const known = watch.members.get(key);
  if (known !== undefined) {
    return known;
  }
  const started = await $.clock.now();
  const path = `projects/${projectId}/members/all?query=${encodeURIComponent(username)}&per_page=100`;
  try {
    const stdout = await api($, where, [path]);
    const is = isMemberOf(parsed(parseMembers(stdout), "project members"), username);
    watch.members.set(key, is);
    emit($, "members.read", { member: is }, true, (await $.clock.now()) - started);
    return is;
  } catch (error) {
    const detail = { error: error instanceof Error ? error.message : String(error) };
    emit($, "members.read", detail, false, (await $.clock.now()) - started);
    return false;
  }
}

/** The lowercased usernames, among those with comments to quote, that are project members. */
export async function trustedOf(
  $: EngineInterface,
  watch: Watch,
  where: Where,
  snapshot: Snapshot,
  promoted: Promoted[],
): Promise<Set<string>> {
  const authors = promoted.flatMap((d) =>
    d.kind === "feedback" && d.notes.some(({ body }) => body.trim() !== "") ? [d.author] : [],
  );
  const members = await Promise.all(
    authors.map((author) => isMember($, watch, where, snapshot.projectId, author)),
  );
  return new Set(authors.filter((_, i) => members[i]).map((author) => author.toLowerCase()));
}
