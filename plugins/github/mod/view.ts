import type { JsonObject } from "../json.ts";
export const VIEW_FIELDS =
  "number,title,url,author,state,headRefOid,baseRefName,mergeable,mergeStateStatus,reviewDecision,reviewRequests,latestReviews,statusCheckRollup,reviews,comments";

export interface CheckNode {
  __typename?: string;
  name?: string | null;
  workflowName?: string | null;
  context?: string | null;
  status?: string | null;
  conclusion?: string | null;
  state?: string | null;
  startedAt?: string | null;
}

export interface ReviewNode {
  id: string;
  author?: { login?: string } | null;
  authorAssociation?: string | null;
  state: string;
  body?: string | null;
  submittedAt?: string | null;
}

export interface CommentNode {
  id: string;
  author?: { login?: string } | null;
  authorAssociation?: string | null;
  body?: string | null;
  createdAt?: string | null;
  isMinimized?: boolean;
  viewerDidAuthor?: boolean;
}

export interface PrView {
  number: number;
  title?: string | null;
  url: string;
  author?: { login?: string } | null;
  state: string;
  headRefOid: string;
  baseRefName?: string | null;
  mergeable?: string | null;
  mergeStateStatus?: string | null;
  reviewDecision?: string | null;
  /** Requested reviewers yet to review: a user's login, or a team's slug. */
  reviewRequests?: string[] | null;
  /** Each reviewer's latest review. */
  latestReviews?: ReviewNode[] | null;
  statusCheckRollup?: CheckNode[] | null;
  reviews?: ReviewNode[] | null;
  comments?: CommentNode[] | null;
}

const isRecord = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const textOf = (value: unknown): string | null => (typeof value === "string" ? value : null);

const loginOf = (value: unknown): { login: string } | null => {
  const login = isRecord(value) ? textOf(value.login) : null;
  return login === null ? null : { login };
};

function checkOf(value: unknown): CheckNode | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  return {
    __typename: textOf(value.__typename) ?? "CheckRun",
    name: textOf(value.name),
    workflowName: textOf(value.workflowName),
    context: textOf(value.context),
    status: textOf(value.status),
    conclusion: textOf(value.conclusion),
    state: textOf(value.state),
    startedAt: textOf(value.startedAt),
  };
}

function reviewOf(value: unknown): ReviewNode | undefined {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.state !== "string") {
    return undefined;
  }
  return {
    id: value.id,
    state: value.state,
    author: loginOf(value.author),
    authorAssociation: textOf(value.authorAssociation),
    body: textOf(value.body),
    submittedAt: textOf(value.submittedAt),
  };
}

function commentOf(value: unknown): CommentNode | undefined {
  if (!isRecord(value) || typeof value.id !== "string") {
    return undefined;
  }
  return {
    id: value.id,
    author: loginOf(value.author),
    authorAssociation: textOf(value.authorAssociation),
    body: textOf(value.body),
    createdAt: textOf(value.createdAt),
    isMinimized: value.isMinimized === true,
    viewerDidAuthor: value.viewerDidAuthor === true,
  };
}

function requestOf(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  return textOf(value.login) ?? textOf(value.slug) ?? textOf(value.name) ?? undefined;
}

function listOf<T>(value: unknown, item: (v: unknown) => T | undefined): T[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map(item).filter((v): v is T => v !== undefined);
}

/** Narrows `gh pr view --json` output to a PrView, or undefined when it is not one. */
export function parseView(stdout: string): PrView | undefined {
  let value: unknown;
  try {
    value = JSON.parse(stdout);
  } catch {
    // The caller reports malformed output as an unexpected shape.
    return undefined;
  }
  if (
    !isRecord(value) ||
    typeof value.number !== "number" ||
    typeof value.url !== "string" ||
    typeof value.state !== "string" ||
    typeof value.headRefOid !== "string"
  ) {
    return undefined;
  }
  return {
    number: value.number,
    title: textOf(value.title),
    url: value.url,
    author: loginOf(value.author),
    state: value.state,
    headRefOid: value.headRefOid,
    baseRefName: textOf(value.baseRefName),
    mergeable: textOf(value.mergeable),
    mergeStateStatus: textOf(value.mergeStateStatus),
    reviewDecision: textOf(value.reviewDecision),
    reviewRequests: listOf(value.reviewRequests, requestOf),
    latestReviews: listOf(value.latestReviews, reviewOf),
    statusCheckRollup: listOf(value.statusCheckRollup, checkOf),
    reviews: listOf(value.reviews, reviewOf),
    comments: listOf(value.comments, commentOf),
  };
}

/** A comment to quote, with the diff location it was left on. */
export interface Quote {
  body: string;
  /** `path:line`, or the bare path for a comment on a whole file. */
  at?: string;
}

// The path is the branch author's to name, so a backtick or control character could break its code span.
export function locationOf(path: string | null, line: number | null): string | undefined {
  if (path === null) {
    return undefined;
  }
  const clean = path.replaceAll(/[`\p{Cc}\p{Cf}]/gu, "");
  return line === null ? clean : `${clean}:${line}`;
}

/** What `gh pr view` leaves out, read with one GraphQL query. */
export interface Extras {
  /** Unresolved review threads, each with its latest comment. */
  threads: CommentNode[];
  /** Logins GitHub types as bots among the PR's commenters and reviewers. */
  bots: string[];
  /** Each review's inline comments by review id, each at its diff location. */
  inline: Record<string, Quote[]>;
  hasQueue: boolean;
  isAutoMerge: boolean;
  /** Position in the merge queue, counted from 1, or undefined when not queued. */
  queued: number | undefined;
}

export const EXTRAS_QUERY = `query($owner: String!, $name: String!, $pr: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $pr) {
      isMergeQueueEnabled
      autoMergeRequest { enabledAt }
      mergeQueueEntry { position }
      comments(last: 100) { nodes { author { __typename login } } }
      reviews(last: 100) {
        nodes { id author { __typename login } comments(first: 50) { nodes { path line originalLine body } } }
      }
      reviewThreads(first: 100) {
        nodes { isResolved comments(last: 1) { nodes { id author { login } body createdAt } } }
      }
    }
  }
}`;

// An outdated comment has no `line` on the current diff, so it keeps the line it was left on.
function inlineOf(value: unknown): Quote | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const line = typeof value.line === "number" ? value.line : value.originalLine;
  const at = locationOf(textOf(value.path), typeof line === "number" ? line : null);
  const body = textOf(value.body) ?? "";
  return at === undefined ? { body } : { body, at };
}

/** Narrows the EXTRAS_QUERY response, or undefined when it is not one. */
export function parseExtras(stdout: string): Extras | undefined {
  let value: unknown;
  try {
    value = JSON.parse(stdout);
  } catch {
    // The caller reports malformed output as an unexpected shape.
    return undefined;
  }
  const data = isRecord(value) && isRecord(value.data) ? value.data : undefined;
  const repo = isRecord(data?.repository) ? data.repository : undefined;
  const pr = isRecord(repo?.pullRequest) ? repo.pullRequest : undefined;
  if (pr === undefined) {
    return undefined;
  }
  const nodes = isRecord(pr.reviewThreads) ? pr.reviewThreads.nodes : undefined;
  const threads = listOf(nodes, (thread) => {
    if (!isRecord(thread) || thread.isResolved === true) {
      return undefined;
    }
    const comments = isRecord(thread.comments) ? thread.comments.nodes : undefined;
    return listOf(comments, commentOf).at(-1);
  });
  const entry = isRecord(pr.mergeQueueEntry) ? pr.mergeQueueEntry : undefined;
  const authors = [pr.comments, pr.reviews].flatMap((connection) =>
    listOf(isRecord(connection) ? connection.nodes : undefined, (node) => {
      const author = isRecord(node) && isRecord(node.author) ? node.author : undefined;
      return author?.__typename === "Bot" ? (textOf(author.login) ?? undefined) : undefined;
    }),
  );
  const inline: Extras["inline"] = {};
  const reviews = isRecord(pr.reviews) ? pr.reviews.nodes : undefined;
  for (const review of Array.isArray(reviews) ? reviews : []) {
    if (!isRecord(review) || typeof review.id !== "string") {
      continue;
    }
    const comments = isRecord(review.comments) ? review.comments.nodes : undefined;
    inline[review.id] = listOf(comments, inlineOf);
  }
  return {
    threads,
    bots: [...new Set(authors)],
    inline,
    hasQueue: pr.isMergeQueueEnabled === true,
    isAutoMerge: isRecord(pr.autoMergeRequest),
    queued: typeof entry?.position === "number" ? entry.position : undefined,
  };
}
