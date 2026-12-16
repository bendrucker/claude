import { quoteOf } from "./view.ts";
import type { Approvals, Discussion, Job, MrView, Note, Quote, Reviewer } from "./view.ts";

export type Phase = "none" | "pending" | "passing" | "failing";

/** What stands between the branch and a merge that the session can fix. */
export type Block = "conflict" | "behind" | "none";

export interface Snapshot {
  mr: number;
  projectId: number;
  title: string;
  url: string;
  state: string;
  /** False when another user opened the MR. */
  isAuthor: boolean;
  head: string;
  /** False when the head is a commit this checkout has never seen. */
  isHeadKnown: boolean;
  target: string;
  /** Undefined while GitLab is still computing mergeability. */
  block: Block | undefined;
  pipeline: number | undefined;
  phase: Phase;
  total: number;
  pending: number;
  failed: string[];
  /** Every job, sorted, as the pane lists them. */
  checks: { label: string; outcome: "pending" | "passed" | "failed" }[];
  isChangesRequested: boolean;
  isApproved: boolean;
  approvalsLeft: number;
  approvers: string[];
  /** Reviewers other than the session's own user yet to review, sorted. */
  requested: string[];
  /** Reviewers other than the session's own user who requested changes, sorted. */
  asked: string[];
  noteCursor: number;
  notes: ({ id: number; author: string } & Quote)[];
  /** Notes kept from the model as noise, with why. */
  muted: { id: string; author: string; reason: string }[];
  /** Unresolved threads whose latest note is not the session's own. */
  threads: number;
  merging: Merging;
}

/** How the MR merges itself: auto-merge waiting on its pipeline, or a merge train. */
export type Merging =
  | { kind: "none"; hasQueue: boolean }
  | { kind: "auto"; hasQueue: boolean }
  | { kind: "queued"; position: number };

/** What counts as noise beyond the built-in chatter rules. */
export interface Noise {
  /** Usernames taken as bots beyond the service-account conventions. */
  bots: Set<string>;
  /** Usernames whose notes are never sent. */
  authors: Set<string>;
  /** A bot note body that carries nothing to act on. */
  body: RegExp | undefined;
}

const usernamesOf = (names: string) =>
  names
    .split(",")
    .map((username) => username.trim().toLowerCase())
    .filter(Boolean);

/** Reads the plugin's `reviewers`, `ignore`, and `ignoreBody` options. */
export function noiseOf(
  reviewers: string,
  ignore: string,
  ignoreBody: string,
): { noise: Noise; error?: string } {
  const noise: Noise = {
    bots: new Set(usernamesOf(reviewers)),
    authors: new Set(usernamesOf(ignore)),
    body: undefined,
  };
  if (ignoreBody === "") {
    return { noise };
  }
  try {
    return { noise: { ...noise, body: new RegExp(ignoreBody) } };
  } catch (error) {
    return { noise, error: String(error) };
  }
}

const NO_NOISE = noiseOf("", "", "").noise;

// Service accounts end in `-bot` or `_bot`, and token accounts are `group_<id>_bot_<hash>`.
const SERVICE_ACCOUNT = /[_-]bot$|^(?:group|project)_\d+_bot_[0-9a-f]+$/;

const isBot = (username: string, noise: Noise) => {
  const name = username.toLowerCase();
  return SERVICE_ACCOUNT.test(name) || noise.bots.has(name);
};

// What a note shows once its hidden markup and tags are gone.
const visibleOf = (body: string) =>
  body
    .replaceAll(/<!--[\s\S]*?-->/g, "")
    .replaceAll(/<[^>]*>/g, "")
    .trim();

// A bot's note with nothing to act on, by its shape alone: links to a tracker,
// and summaries and acknowledgements led by the hidden marker a bot finds its
// note again by.
const CHATTER: [reason: string, test: (body: string, visible: string) => boolean][] = [
  ["link", (body, visible) => !visible.includes("\n") && /https?:\/\//.test(body)],
  ["marked", (body) => body.startsWith("<!--")],
];

function chatterOf(note: Note, noise: Noise): string | undefined {
  if (noise.authors.has(note.author.toLowerCase())) {
    return "author";
  }
  if (!isBot(note.author, noise)) {
    return undefined;
  }
  // A bot's note on a diff line is a finding.
  if (note.type === "DiffNote") {
    return undefined;
  }
  const text = note.body.trim();
  if (noise.body?.test(text) === true) {
    return "body";
  }
  const visible = visibleOf(text);
  return CHATTER.find(([, test]) => test(text, visible))?.[0];
}

// A locked MR is mid-merge and still open.
const OPEN = new Set(["opened", "locked"]);
export const isOpen = (snapshot: Snapshot): boolean => OPEN.has(snapshot.state);

const PENDING = new Set([
  "created",
  "waiting_for_resource",
  "preparing",
  "pending",
  "running",
  "scheduled",
]);

// A pipeline is manual only when a blocking manual job holds it, while a
// non-blocking manual job sits in a finished pipeline.
const PIPELINE_PENDING = new Set([...PENDING, "manual"]);

const LABEL_MAX = 80;

// Anyone who can edit .gitlab-ci.yml names its jobs, and the label reaches the model.
function flatten(text: string): string {
  const flat = text
    .replaceAll(/[\p{Cc}\u2028\u2029]/gu, " ")
    .replaceAll(/\s+/g, " ")
    .trim();
  return flat === "" ? "job" : flat;
}

export function shown(label: string): string {
  return label.length > LABEL_MAX ? `${label.slice(0, LABEL_MAX - 1)}…` : label;
}

export interface Read {
  view: MrView;
  approvals: Approvals;
  notes: Note[];
  jobs: Job[];
  reviewers: Reviewer[];
  discussions?: Discussion[];
  merging?: Merging;
  me: string;
  isHeadKnown: boolean;
  noise?: Noise;
  /** Wall-clock spans of this session's turns, the last one open while a turn runs. */
  turns?: Span[];
}

export type Span = [start: number, end: number | undefined];

// The person shares the session's username, so a note under it is the session's own
// when it carries Claude Code's footer or lands while one of its turns runs.
const FOOTER = /Generated (by|with) \[Claude Code\]/;
const SLACK_MS = 10_000;

function isOwn(body: string, at: string, turns: Span[]): boolean {
  if (FOOTER.test(body)) {
    return true;
  }
  const time = Date.parse(at);
  if (Number.isNaN(time)) {
    return true;
  }
  return turns.some(
    ([start, end]) => time >= start - SLACK_MS && time <= (end ?? Infinity) + SLACK_MS,
  );
}

function phaseOf(read: Read, failed: string[], pending: number): Phase {
  const pipeline = read.view.pipeline;
  if (pipeline === null) {
    return "none";
  }
  if (failed.length > 0) {
    return "failing";
  }
  if (pending > 0 || PIPELINE_PENDING.has(pipeline.status)) {
    return "pending";
  }
  if (pipeline.status === "canceled" || pipeline.status === "skipped") {
    return "none";
  }
  return "passing";
}

const UNDECIDED = new Set(["checking", "unchecked", "preparing"]);

// `detailed_merge_status` can lead `has_conflicts`, so either one decides.
// GitLab reports need_rebase only where the merge method requires an up-to-date branch.
function blockOf(view: MrView): Block | undefined {
  if (view.hasConflicts || view.detailedMergeStatus === "conflict") {
    return "conflict";
  }
  if (UNDECIDED.has(view.detailedMergeStatus ?? "")) {
    return undefined;
  }
  return view.detailedMergeStatus === "need_rebase" ? "behind" : "none";
}

const WAITING = new Set(["UNREVIEWED", "REVIEW_STARTED"]);

const reviewersIn = ({ reviewers, me }: Read, states: Set<string>) =>
  reviewers
    .filter((r) => states.has(r.state) && r.user !== me)
    .map((r) => r.user)
    .toSorted();

export function snapshotOf(read: Read): Snapshot {
  const { view, approvals, notes, jobs, me, turns = [] } = read;
  const failed: string[] = [];
  let pending = 0;
  const isManual = view.pipeline?.status === "manual";
  const checks: Snapshot["checks"] = [];
  for (const job of jobs) {
    const label = flatten(job.name);
    if (job.status === "failed" && !job.allowFailure) {
      failed.push(label);
      checks.push({ label, outcome: "failed" });
    } else if (PENDING.has(job.status) || (isManual && job.status === "manual")) {
      pending += 1;
      checks.push({ label, outcome: "pending" });
    } else {
      checks.push({ label, outcome: "passed" });
    }
  }
  // A failed downstream pipeline fails its trigger job, which the jobs list leaves out.
  if (view.pipeline?.status === "failed" && failed.length === 0) {
    failed.push("pipeline");
  }
  failed.sort();
  const noise = read.noise ?? NO_NOISE;
  const kept: Snapshot["notes"] = [];
  const muted: Snapshot["muted"] = [];
  for (const note of notes) {
    const { id, author } = note;
    if (note.isSystem || (author === me && isOwn(note.body, note.createdAt, turns))) {
      continue;
    }
    const reason = chatterOf(note, noise);
    if (reason === undefined) {
      kept.push({ id, author, ...quoteOf(note.body, note.at) });
    } else {
      muted.push({ id: String(id), author, reason });
    }
  }
  return {
    mr: view.iid,
    projectId: view.projectId,
    title: view.title,
    url: view.url,
    state: view.state,
    // An unread author keeps every promotion.
    isAuthor: view.author === null || view.author.toLowerCase() === me.toLowerCase(),
    head: view.sha,
    isHeadKnown: read.isHeadKnown,
    target: view.target,
    block: blockOf(view),
    pipeline: view.pipeline?.id,
    phase: phaseOf(read, failed, pending),
    total: jobs.length,
    pending,
    failed: [...new Set(failed)],
    checks: checks.toSorted((a, b) => a.label.localeCompare(b.label)),
    isChangesRequested: view.detailedMergeStatus === "requested_changes",
    isApproved: approvals.approvedBy.length > 0 && approvals.approvalsLeft === 0,
    approvalsLeft: approvals.approvalsLeft,
    approvers: approvals.approvedBy.filter((name) => name !== me).toSorted(),
    // A re-request resets a reviewer to unreviewed.
    requested: reviewersIn(read, WAITING),
    asked: reviewersIn(read, new Set(["REQUESTED_CHANGES"])),
    noteCursor: Math.max(0, ...notes.map((n) => n.id)),
    notes: kept,
    muted,
    threads: (read.discussions ?? []).filter(
      (d) => d.isOpen && !(d.last?.author === me && isOwn(d.last.body, d.last.created_at, turns)),
    ).length,
    merging: read.merging ?? { kind: "none", hasQueue: false },
  };
}

/** Whose move the review waits on, and on whom. */
export interface Turn {
  turn: "author" | "reviewer" | "ready" | "none";
  waiting: string[];
}

// A request for changes holds the turn until its reviewer is asked again, which
// resets them to unreviewed. A pending request otherwise follows handled feedback.
export function turnOf(snapshot: Snapshot): Turn {
  if (snapshot.asked.length > 0) {
    return { turn: "author", waiting: snapshot.asked };
  }
  if (snapshot.requested.length > 0) {
    return { turn: "reviewer", waiting: snapshot.requested };
  }
  if (snapshot.isChangesRequested) {
    return { turn: "author", waiting: [] };
  }
  return { turn: snapshot.isApproved ? "ready" : "none", waiting: [] };
}
