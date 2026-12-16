import type { CheckNode, Extras, PrView, Quote } from "./view.ts";

export type Phase = "none" | "pending" | "passing" | "failing";

/** What stands between the branch and a merge that the session can fix. */
export type Block = "conflict" | "behind" | "none";

export interface Snapshot {
  pr: number;
  title: string;
  url: string;
  state: string;
  /** False when another login opened the PR, and true when the session's login is unknown. */
  isAuthor: boolean;
  head: string;
  /** False when the head is a commit this checkout has never seen. */
  isHeadKnown: boolean;
  base: string;
  /** Undefined while GitHub is still computing mergeability. */
  block: Block | undefined;
  phase: Phase;
  total: number;
  pending: number;
  failed: string[];
  /** Every check by its latest run, sorted, as the pane lists them. */
  checks: { label: string; outcome: Outcome }[];
  reviewDecision: string;
  /** Requested reviewers other than the session's own login, sorted. */
  requested: string[];
  /** Reviewers whose latest review requests changes and who were not asked again, sorted. */
  asked: string[];
  /** Each review's body leads its quotes, followed by its inline comments. */
  reviews: { id: string; author: string; state: string; quotes: Quote[] }[];
  comments: { id: string; author: string; body: string }[];
  /** Lowercased logins whose comments are quoted: those with write access, and apps. */
  trusted: string[];
  /** Comments and checks kept from the model as noise, with why. */
  muted: { id: string; author: string; reason: string }[];
  /** Unresolved review threads whose latest comment is not the session's own. */
  threads: number;
  merging: Merging;
}

/** How the PR merges itself: auto-merge waiting on its checks, or a merge queue. */
export type Merging =
  | { kind: "none"; hasQueue: boolean }
  | { kind: "auto"; hasQueue: boolean }
  | { kind: "queued"; position: number };

/** What counts as noise beyond the built-in chatter rules. */
export interface Noise {
  /** Logins taken as bots beyond the naming conventions. */
  bots: Set<string>;
  /** Logins whose comments are never sent. */
  authors: Set<string>;
  /** A bot comment body that carries nothing to act on. */
  body: RegExp | undefined;
}

const loginsOf = (list: string) =>
  list
    .split(",")
    .map((login) => login.trim().toLowerCase())
    .filter(Boolean);

/** Reads the plugin's `reviewers`, `ignore`, and `ignoreBody` options. */
export function noiseOf(
  reviewers: string,
  ignore: string,
  ignoreBody: string,
): { noise: Noise; error?: string } {
  const noise: Noise = {
    bots: new Set(loginsOf(reviewers)),
    authors: new Set(loginsOf(ignore)),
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

// `gh pr view` names an author by login alone, which drops an app's `[bot]` suffix,
// so the extras query's author types name the rest.
const BOT = /\[bot\]$|^app\/|[-_]bot$/i;

const isBot = (login: string, noise: Noise) =>
  BOT.test(login) || noise.bots.has(login.toLowerCase());

// What a comment shows once its hidden markup and tags are gone.
const visibleOf = (body: string) =>
  body
    .replaceAll(/<!--[\s\S]*?-->/g, "")
    .replaceAll(/<[^>]*>/g, "")
    .trim();

// A bot's top-level comment with nothing to act on, by its shape alone: a bot's
// findings arrive as a review, so these are links to a tracker, and summaries and
// acknowledgements led by the hidden marker a bot finds its comment again by.
const CHATTER: [reason: string, test: (body: string, visible: string) => boolean][] = [
  ["link", (body, visible) => !visible.includes("\n") && /https?:\/\//.test(body)],
  ["marked", (body) => body.startsWith("<!--")],
];

function chatterOf(login: string, body: string, noise: Noise): string | undefined {
  if (noise.authors.has(login.toLowerCase())) {
    return "author";
  }
  if (!isBot(login, noise)) {
    return undefined;
  }
  const text = body.trim();
  if (noise.body?.test(text) === true) {
    return "body";
  }
  const visible = visibleOf(text);
  return CHATTER.find(([, test]) => test(text, visible))?.[0];
}

const stem = (text: string) => /[a-z]+/.exec(text.toLowerCase())?.[0] ?? "";

// A review bot also reports its verdict as a check named for it, which its review
// already carries.
function reviewerOf(label: string, bots: string[]): string | undefined {
  const word = stem(label);
  if (word.length < 4) {
    return undefined;
  }
  return bots.find((login) => {
    const name = stem(login);
    return name.length >= 4 && (name.startsWith(word) || word.startsWith(name));
  });
}

/** The session's own login and whether the PR head commit exists locally. */
export interface Local {
  me: string | undefined;
  isHeadKnown: boolean;
  noise?: Noise;
  /** Wall-clock spans of this session's turns, the last one open while a turn runs. */
  turns?: Span[];
  extras?: Extras | undefined;
}

export type Span = [start: number, end: number | undefined];

// The person shares the session's login, so a post under it is the session's own
// when it carries Claude Code's footer or lands while one of its turns runs.
const FOOTER = /Generated (by|with) \[Claude Code\]/;
const SLACK_MS = 10_000;

function isOwn(body: string, at: string | null | undefined, turns: Span[]): boolean {
  if (FOOTER.test(body)) {
    return true;
  }
  const time = Date.parse(at ?? "");
  if (Number.isNaN(time)) {
    return true;
  }
  return turns.some(
    ([start, end]) => time >= start - SLACK_MS && time <= (end ?? Infinity) + SLACK_MS,
  );
}
// CANCELLED stays out: a newer push or a concurrency group usually cancelled it.
const FAILED = new Set(["FAILURE", "TIMED_OUT", "ACTION_REQUIRED", "STARTUP_FAILURE", "ERROR"]);
const PENDING_STATES = new Set(["PENDING", "EXPECTED"]);

export type Outcome = "pending" | "passed" | "failed";

function outcomeOf(node: CheckNode): Outcome {
  if (node.__typename === "StatusContext") {
    if (PENDING_STATES.has(node.state ?? "")) {
      return "pending";
    }
    return FAILED.has(node.state ?? "") ? "failed" : "passed";
  }
  if (node.status !== "COMPLETED") {
    return "pending";
  }
  return FAILED.has(node.conclusion ?? "") ? "failed" : "passed";
}

const LABEL_MAX = 80;

// Any app with checks access names its checks, and the label reaches the model.
function flatten(text: string): string {
  const flat = text
    .replaceAll(/[\p{Cc}\u2028\u2029]/gu, " ")
    .replaceAll(/\s+/g, " ")
    .trim();
  return flat === "" ? "check" : flat;
}

// The full label identifies a check. Only what is shown is shortened.
function labelOf(node: CheckNode): string {
  if (node.__typename === "StatusContext") {
    return flatten(node.context ?? "status");
  }
  const name = node.name ?? "check";
  const workflow = node.workflowName ?? "";
  return flatten(workflow === "" ? name : `${workflow} / ${name}`);
}

export function shown(label: string): string {
  return label.length > LABEL_MAX ? `${label.slice(0, LABEL_MAX - 1)}…` : label;
}

// A rerun lists beside the run it replaces, so keep the latest start per label.
// One not started yet is queued, hence newest.
function latest(nodes: CheckNode[]): CheckNode[] {
  const byLabel = new Map<string, CheckNode>();
  for (const node of nodes) {
    const label = `${node.__typename}:${labelOf(node)}`;
    const held = byLabel.get(label);
    if (held === undefined || (held.startedAt ?? "\uFFFF") <= (node.startedAt ?? "\uFFFF")) {
      byLabel.set(label, node);
    }
  }
  return [...byLabel.values()];
}

// `mergeable` and `mergeStateStatus` can lag each other, so either one decides.
// GitHub reports BEHIND only where a ruleset requires an up-to-date branch.
function blockOf(view: PrView): Block | undefined {
  if (view.mergeable === "CONFLICTING" || view.mergeStateStatus === "DIRTY") {
    return "conflict";
  }
  if (view.mergeStateStatus === "BEHIND") {
    return "behind";
  }
  if (view.mergeable === "UNKNOWN" || view.mergeStateStatus === "UNKNOWN") {
    return undefined;
  }
  return "none";
}

const VERDICTS = new Set(["APPROVED", "CHANGES_REQUESTED", "DISMISSED"]);

// A comment after a request for changes leaves it standing, and `latestReviews`
// keeps only the comment, so each reviewer's last verdict decides.
function askedOf(view: PrView): string[] {
  const verdicts = new Map<string, string>();
  for (const r of [...(view.latestReviews ?? []), ...(view.reviews ?? [])]) {
    if (VERDICTS.has(r.state)) {
      verdicts.set(r.author?.login ?? "someone", r.state);
    }
  }
  return [...verdicts]
    .filter(([, state]) => state === "CHANGES_REQUESTED")
    .map(([login]) => login)
    .toSorted();
}

// GitHub reports write access as one of these, and only a repository admin installs an app.
const WRITERS = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);

function trustedOf(view: PrView, extras: Extras | undefined): string[] {
  const writers = [...(view.reviews ?? []), ...(view.comments ?? [])].flatMap((node) =>
    WRITERS.has(node.authorAssociation ?? "") && node.author?.login !== undefined
      ? [node.author.login]
      : [],
  );
  const logins = [...writers, ...(extras?.bots ?? [])].map((login) => login.toLowerCase());
  return [...new Set(logins)].toSorted();
}

// An unknown login on either side keeps every promotion, as before authorship was read.
const isAuthorOf = (author: string | undefined, me: string | undefined) =>
  author === undefined || me === undefined || author.toLowerCase() === me.toLowerCase();

export function snapshotOf(view: PrView, local: Local): Snapshot {
  const { extras, turns = [] } = local;
  const base = local.noise ?? NO_NOISE;
  const noise = {
    ...base,
    bots: new Set([...base.bots, ...(extras?.bots ?? []).map((l) => l.toLowerCase())]),
  };
  const muted: Snapshot["muted"] = [];
  // A reply to a review thread is itself a review, so the session's own replies come back here.
  const reviews: Snapshot["reviews"] = [];
  for (const r of view.reviews ?? []) {
    const author = r.author?.login ?? "someone";
    if (author === local.me && isOwn(r.body ?? "", r.submittedAt, turns)) {
      continue;
    }
    // A bot's bodiless comment review is its reply in a thread, such as an acknowledgement.
    const isReply = r.state === "COMMENTED" && (r.body ?? "").trim() === "" && isBot(author, noise);
    if (isReply) {
      muted.push({ id: r.id, author, reason: "review.reply" });
    } else {
      const quotes = [{ body: r.body ?? "" }, ...(extras?.inline[r.id] ?? [])];
      reviews.push({ id: r.id, author, state: r.state, quotes });
    }
  }
  const authors = (view.reviews ?? []).map((r) => r.author?.login ?? "someone");
  const bots = [...new Set(authors.filter((login) => login !== local.me && isBot(login, noise)))];
  const checks = latest(view.statusCheckRollup ?? []);
  const failed: string[] = [];
  let pending = 0;
  const listed: Snapshot["checks"] = [];
  for (const node of checks) {
    const outcome = outcomeOf(node);
    const label = labelOf(node);
    listed.push({ label, outcome });
    if (outcome === "pending") {
      pending += 1;
    }
    if (outcome !== "failed") {
      continue;
    }
    // An Actions job is never a review app's verdict.
    const author = node.workflowName ? undefined : reviewerOf(label, bots);
    if (author === undefined) {
      failed.push(label);
    } else {
      muted.push({ id: `${view.headRefOid}:${label}`, author, reason: "review.check" });
    }
  }
  failed.sort();
  let phase: Phase = "passing";
  if (checks.length === 0) {
    phase = "none";
  } else if (failed.length > 0) {
    phase = "failing";
  } else if (pending > 0) {
    phase = "pending";
  }
  const comments: Snapshot["comments"] = [];
  for (const c of view.comments ?? []) {
    const isMine = c.viewerDidAuthor === true || c.author?.login === local.me;
    if (c.isMinimized || (isMine && isOwn(c.body ?? "", c.createdAt, turns))) {
      continue;
    }
    const author = c.author?.login ?? "someone";
    const reason = chatterOf(author, c.body ?? "", noise);
    if (reason === undefined) {
      comments.push({ id: c.id, author, body: c.body ?? "" });
    } else {
      muted.push({ id: c.id, author, reason });
    }
  }
  return {
    pr: view.number,
    title: view.title ?? "",
    url: view.url,
    state: view.state,
    isAuthor: isAuthorOf(view.author?.login, local.me),
    head: view.headRefOid,
    isHeadKnown: local.isHeadKnown,
    base: view.baseRefName ?? "",
    block: blockOf(view),
    phase,
    total: checks.length,
    pending,
    failed,
    checks: listed.toSorted((a, b) => a.label.localeCompare(b.label)),
    reviewDecision: view.reviewDecision ?? "",
    requested: (view.reviewRequests ?? []).filter((login) => login !== local.me).toSorted(),
    asked: askedOf(view).filter(
      (login) => login !== local.me && !view.reviewRequests?.includes(login),
    ),
    reviews,
    comments,
    trusted: trustedOf(view, extras),
    muted,
    threads: (extras?.threads ?? []).filter(
      (c) => !(c.author?.login === local.me && isOwn(c.body ?? "", c.createdAt, turns)),
    ).length,
    merging: mergingOf(extras),
  };
}

function mergingOf(extras: Extras | undefined): Merging {
  if (extras?.queued !== undefined) {
    return { kind: "queued", position: extras.queued };
  }
  return {
    kind: extras?.isAutoMerge === true ? "auto" : "none",
    hasQueue: extras?.hasQueue === true,
  };
}
