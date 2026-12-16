import type { Block, Merging, Snapshot } from "./snapshot.ts";
import type { Quote } from "./view.ts";

export type Decision =
  | { action: "promote"; kind: "pr.merged" }
  | { action: "promote"; kind: "pr.closed" }
  | { action: "promote"; kind: "conflict" }
  | { action: "promote"; kind: "behind" }
  | { action: "promote"; kind: "push.foreign"; from: string }
  | { action: "promote"; kind: "ci.failed"; failed: string[] }
  | { action: "promote"; kind: "ci.passed" }
  | {
      action: "promote";
      kind: "feedback";
      author: string;
      states: string[];
      comments: number;
      /** The new reviews and comments, oldest first. */
      quotes: Quote[];
    }
  | { action: "promote"; kind: "merge.dropped"; from: "auto" | "queued" }
  | { action: "drop"; kind: "merging"; to: Merging["kind"] }
  | { action: "drop"; kind: "unblocked" }
  | { action: "drop"; kind: "ci.passing" | "ci.pending" | "ci.none" }
  | { action: "drop"; kind: "push"; from: string };

export type Promoted = Extract<Decision, { action: "promote" }>;

/** Whose move the review waits on, and on whom. */
export interface Turn {
  turn: "author" | "reviewer" | "ready" | "none";
  waiting: string[];
}

// A request for changes holds the turn until its reviewer is asked again, which a
// push alone does not do. A pending request otherwise follows handled feedback.
export function turnOf(snapshot: Snapshot): Turn {
  if (snapshot.asked.length > 0) {
    return { turn: "author", waiting: snapshot.asked };
  }
  if (snapshot.requested.length > 0) {
    return { turn: "reviewer", waiting: snapshot.requested };
  }
  if (snapshot.reviewDecision === "CHANGES_REQUESTED") {
    return { turn: "author", waiting: [] };
  }
  return { turn: snapshot.reviewDecision === "APPROVED" ? "ready" : "none", waiting: [] };
}

export const isBlocked = (block: Block | undefined): block is "conflict" | "behind" =>
  block === "conflict" || block === "behind";

/** What a PR first seen already blocked has to say. Nothing else counts at baseline. */
/** Promotes checks turning green, which `decide` drops, for a session waiting on them. */
export function awaitedOf(decisions: Decision[]): Decision[] {
  return decisions.map((d) =>
    d.action === "drop" && d.kind === "ci.passing" ? { action: "promote", kind: "ci.passed" } : d,
  );
}

export function baselineOf(snapshot: Snapshot): Promoted[] {
  if (snapshot.state !== "OPEN" || !isBlocked(snapshot.block)) {
    return [];
  }
  return [{ action: "promote", kind: snapshot.block }];
}

function feedbackOf(prev: Snapshot, next: Snapshot): Decision[] {
  const seen = new Set([...prev.reviews.map((r) => r.id), ...prev.comments.map((c) => c.id)]);
  const byAuthor = new Map<string, { states: string[]; comments: number; quotes: Quote[] }>();
  const entry = (author: string) => {
    const held = byAuthor.get(author) ?? { states: [], comments: 0, quotes: [] };
    byAuthor.set(author, held);
    return held;
  };
  for (const review of next.reviews) {
    if (seen.has(review.id)) {
      continue;
    }
    const held = entry(review.author);
    held.states.push(review.state);
    held.quotes.push(...review.quotes);
  }
  for (const comment of next.comments) {
    if (seen.has(comment.id)) {
      continue;
    }
    const held = entry(comment.author);
    held.comments += 1;
    held.quotes.push({ body: comment.body });
  }
  return [...byAuthor].map(([author, { states, comments, quotes }]) => ({
    action: "promote",
    kind: "feedback",
    author,
    states,
    comments,
    quotes,
  }));
}

/**
 * What changed between two polls of the same PR. The PR merging or closing, a
 * new conflict or required update, a push from outside this checkout, a check
 * that newly fails, and new reviews or comments from someone else are promoted.
 * Every other change is dropped.
 */
export function decide(prev: Snapshot, next: Snapshot): Decision[] {
  if (next.state !== "OPEN") {
    if (prev.state !== "OPEN") {
      return [];
    }
    return [{ action: "promote", kind: next.state === "MERGED" ? "pr.merged" : "pr.closed" }];
  }
  const decisions: Decision[] = [];
  const isSameHead = prev.head === next.head;
  if (!isSameHead) {
    decisions.push(
      next.isHeadKnown
        ? { action: "drop", kind: "push", from: prev.head }
        : { action: "promote", kind: "push.foreign", from: prev.head },
    );
  }

  // A reopened PR starts clear, so a block it still carries is news again.
  const before = prev.state === "OPEN" ? prev.block : "none";
  if (isBlocked(next.block) && next.block !== before) {
    decisions.push({ action: "promote", kind: next.block });
  } else if (next.block === "none" && isBlocked(before)) {
    decisions.push({ action: "drop", kind: "unblocked" });
  }

  const known = new Set(isSameHead ? prev.failed : []);
  const failed = next.failed.filter((label) => !known.has(label));
  if (failed.length > 0) {
    decisions.push({ action: "promote", kind: "ci.failed", failed });
  } else if (next.phase !== prev.phase || !isSameHead) {
    if (next.phase === "passing") {
      decisions.push({ action: "drop", kind: "ci.passing" });
    } else if (next.phase === "pending") {
      decisions.push({ action: "drop", kind: "ci.pending" });
    } else if (next.phase === "none") {
      decisions.push({ action: "drop", kind: "ci.none" });
    }
  }

  const from = prev.merging.kind;
  if (from !== "none" && next.merging.kind === "none") {
    decisions.push({ action: "promote", kind: "merge.dropped", from });
  } else if (from !== next.merging.kind) {
    decisions.push({ action: "drop", kind: "merging", to: next.merging.kind });
  }

  decisions.push(...feedbackOf(prev, next));
  return decisions;
}

// Fixing a conflict, a failure, or feedback is the author's job, so another's PR
// promotes only what changes the checkout itself.
// A pass is sent only to a session that waited on it, whoever opened the PR.
const UNOWNED: ReadonlySet<Promoted["kind"]> = new Set([
  "pr.merged",
  "pr.closed",
  "push.foreign",
  "ci.passed",
]);

/** Splits promotions into those sent for this PR and those withheld because the session did not author it. */
export function ownedOf(
  snapshot: Snapshot,
  promoted: Promoted[],
): { sent: Promoted[]; withheld: Promoted[] } {
  if (snapshot.isAuthor) {
    return { sent: promoted, withheld: [] };
  }
  return {
    sent: promoted.filter((d) => UNOWNED.has(d.kind)),
    withheld: promoted.filter((d) => !UNOWNED.has(d.kind)),
  };
}

/**
 * Folds a retried send into fresh decisions as one message: the latest block,
 * the earliest foreign push, every failed check once, and one entry per author.
 */
export function combine(carried: Promoted[], fresh: Promoted[]): Promoted[] {
  const all = [...carried, ...fresh];
  const ended = all.findLast((d) => d.kind === "pr.merged" || d.kind === "pr.closed");
  if (ended !== undefined) {
    return [ended];
  }
  const out: Promoted[] = [];
  const block = all.findLast((d) => d.kind === "conflict" || d.kind === "behind");
  if (block !== undefined) {
    out.push(block);
  }
  const push = all.find((d) => d.kind === "push.foreign");
  if (push !== undefined) {
    out.push(push);
  }
  const dropped = all.findLast((d) => d.kind === "merge.dropped");
  if (dropped !== undefined) {
    out.push(dropped);
  }
  const failed = all.flatMap((d) => (d.kind === "ci.failed" ? d.failed : []));
  if (failed.length > 0) {
    out.push({ action: "promote", kind: "ci.failed", failed: [...new Set(failed)].toSorted() });
  } else if (all.some((d) => d.kind === "ci.passed")) {
    out.push({ action: "promote", kind: "ci.passed" });
  }
  const byAuthor = new Map<string, { states: string[]; comments: number; quotes: Quote[] }>();
  for (const d of all) {
    if (d.kind !== "feedback") {
      continue;
    }
    const held = byAuthor.get(d.author) ?? { states: [], comments: 0, quotes: [] };
    byAuthor.set(d.author, {
      states: [...held.states, ...d.states],
      comments: held.comments + d.comments,
      quotes: [...held.quotes, ...d.quotes],
    });
  }
  for (const [author, { states, comments, quotes }] of byAuthor) {
    out.push({ action: "promote", kind: "feedback", author, states, comments, quotes });
  }
  return out;
}
