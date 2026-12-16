import { isOpen } from "./snapshot.ts";
import type { Block, Merging, Snapshot } from "./snapshot.ts";
import { quoteOf } from "./view.ts";
import type { Quote } from "./view.ts";

export type Approval = "approved" | "unapproved" | null;

export type Decision =
  | { action: "promote"; kind: "mr.merged" }
  | { action: "promote"; kind: "mr.closed" }
  | { action: "promote"; kind: "conflict" }
  | { action: "promote"; kind: "behind" }
  | { action: "promote"; kind: "push.foreign"; from: string }
  | { action: "promote"; kind: "ci.failed"; failed: string[] }
  | { action: "promote"; kind: "ci.passed" }
  | { action: "promote"; kind: "changes_requested" }
  | { action: "promote"; kind: "feedback"; author: string; approval: Approval; notes: Quote[] }
  | { action: "promote"; kind: "merge.dropped"; from: "auto" | "queued" }
  | { action: "drop"; kind: "merging"; to: Merging["kind"] }
  | { action: "drop"; kind: "unblocked" }
  | { action: "drop"; kind: "ci.passing" | "ci.pending" | "ci.none" }
  | { action: "drop"; kind: "push"; from: string }
  | { action: "drop"; kind: "approvals.reset"; authors: string[] };

export type Promoted = Extract<Decision, { action: "promote" }>;

export const isBlocked = (block: Block | undefined): block is "conflict" | "behind" =>
  block === "conflict" || block === "behind";

/** What an MR first seen already blocked has to say. Nothing else counts at baseline. */
/** Promotes a pipeline turning green, which `decide` drops, for a session waiting on it. */
export function awaitedOf(decisions: Decision[]): Decision[] {
  return decisions.map((d) =>
    d.action === "drop" && d.kind === "ci.passing" ? { action: "promote", kind: "ci.passed" } : d,
  );
}

export function baselineOf(snapshot: Snapshot): Promoted[] {
  if (!isOpen(snapshot) || !isBlocked(snapshot.block)) {
    return [];
  }
  return [{ action: "promote", kind: snapshot.block }];
}

export type Feedback = Extract<Promoted, { kind: "feedback" }>;

function feedbackOf(prev: Snapshot, next: Snapshot, isSameHead: boolean): Decision[] {
  const decisions: Decision[] = [];
  const byAuthor = new Map<string, Feedback>();
  const entry = (author: string): Feedback => {
    const held = byAuthor.get(author) ?? {
      action: "promote",
      kind: "feedback",
      author,
      approval: null,
      notes: [],
    };
    byAuthor.set(author, held);
    return held;
  };
  const before = new Set(prev.approvers);
  const after = new Set(next.approvers);
  for (const author of next.approvers) {
    if (!before.has(author)) {
      entry(author).approval = "approved";
    }
  }
  const removed = prev.approvers.filter((author) => !after.has(author));
  // A push can reset approvals, which no reviewer did.
  if (removed.length > 0 && !isSameHead) {
    decisions.push({ action: "drop", kind: "approvals.reset", authors: removed });
  } else {
    for (const author of removed) {
      entry(author).approval = "unapproved";
    }
  }
  for (const note of next.notes.toSorted((a, b) => a.id - b.id)) {
    if (note.id > prev.noteCursor) {
      entry(note.author).notes.push(quoteOf(note.body, note.at));
    }
  }

  // GitLab names no reviewer for a request for changes.
  if (next.isChangesRequested && !prev.isChangesRequested) {
    decisions.push({ action: "promote", kind: "changes_requested" });
  }
  decisions.push(...byAuthor.values());
  return decisions;
}

/**
 * What changed between two polls of the same MR. The MR merging or closing, a
 * new conflict or required rebase, a push from outside this checkout, a job
 * that newly fails, a request for changes, and new approvals, unapprovals, or
 * comments from someone else are promoted. Every other change is dropped.
 */
export function decide(prev: Snapshot, next: Snapshot): Decision[] {
  if (!isOpen(next)) {
    if (!isOpen(prev)) {
      return [];
    }
    return [{ action: "promote", kind: next.state === "merged" ? "mr.merged" : "mr.closed" }];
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

  // A reopened MR starts clear, so a block it still carries is news again.
  const before = isOpen(prev) ? prev.block : "none";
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

  decisions.push(...feedbackOf(prev, next, isSameHead));
  return decisions;
}

// An approval and its revocation cancel out, since the model saw neither.
function approvalOf(carried: Approval, fresh: Approval): Approval {
  if (fresh === null) {
    return carried;
  }
  if (carried === null) {
    return fresh;
  }
  return carried === fresh ? fresh : null;
}

// Fixing a conflict, a failure, or feedback is the author's job, so another's MR
// promotes only what changes the checkout itself.
// A pass is sent only to a session that waited on it, whoever opened the MR.
const UNOWNED: ReadonlySet<Promoted["kind"]> = new Set([
  "mr.merged",
  "mr.closed",
  "push.foreign",
  "ci.passed",
]);

/** Splits promotions into those sent for this MR and those withheld because the session did not author it. */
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
 * the earliest foreign push, every failed job once, and one entry per author
 * holding their latest approval change.
 */
export function combine(carried: Promoted[], fresh: Promoted[]): Promoted[] {
  const all = [...carried, ...fresh];
  const ended = all.findLast((d) => d.kind === "mr.merged" || d.kind === "mr.closed");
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
  if (all.some((d) => d.kind === "changes_requested")) {
    out.push({ action: "promote", kind: "changes_requested" });
  }
  const byAuthor = new Map<string, Feedback>();
  for (const d of all) {
    if (d.kind !== "feedback") {
      continue;
    }
    const held = byAuthor.get(d.author);
    byAuthor.set(d.author, {
      ...d,
      approval: approvalOf(held?.approval ?? null, d.approval),
      notes: [...(held?.notes ?? []), ...d.notes],
    });
  }
  out.push(...byAuthor.values());
  return out;
}
