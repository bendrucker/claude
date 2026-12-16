import { isBlocked, turnOf } from "./decide.ts";
import type { Turn } from "./decide.ts";
import type { Block, Merging, Phase, Snapshot } from "./snapshot.ts";

/** Whom the PR waits on, which leads the footer. */
type Ball = "author" | "reviewer" | "merging" | "ci" | "none";

// Anything the author can fix outranks a reviewer, who outranks a merge that
// would wait on them anyway. A required review nobody was asked for, or a green
// PR nothing will merge, is the author's.
function ballOf(snapshot: Snapshot): Ball {
  if (snapshot.state !== "OPEN") {
    return "none";
  }
  const { turn } = turnOf(snapshot);
  const isFixable = isBlocked(snapshot.block) || snapshot.phase === "failing";
  const isUnasked = turn === "none" && snapshot.reviewDecision === "REVIEW_REQUIRED";
  if (isFixable || isUnasked || turn === "author" || snapshot.threads > 0) {
    return "author";
  }
  if (turn === "reviewer") {
    return "reviewer";
  }
  if (snapshot.merging.kind !== "none") {
    return "merging";
  }
  return snapshot.phase === "pending" ? "ci" : "author";
}

// Nerd Font Octicons, the icons GitHub draws for each state, keyed by glyph
// name: nf-oct-git_merge is gitMerge.
export const OCT = {
  alert: "\u{f421}",
  arrowDown: "\u{f433}",
  bellSlash: "\u{f478}",
  check: "\u{f42e}",
  checkCircle: "\u{f49e}",
  checklist: "\u{f45e}",
  codeReview: "\u{f4af}",
  commentDiscussion: "\u{f442}",
  dotFill: "\u{f444}",
  eye: "\u{f441}",
  gitMerge: "\u{f419}",
  gitMergeQueue: "\u{f4db}",
  gitPullRequest: "\u{f407}",
  gitPullRequestClosed: "\u{f4dc}",
  hourglass: "\u{f4e3}",
  reply: "\u{f4a8}",
  x: "\u{f467}",
  xCircle: "\u{f52f}",
};

/** Between footer segments: a glyph and its count sit one space apart, segments two. */
export const SEP = "  ";

// The lead is padded to its longest word, so the glyphs after it hold still as it changes.
const LEAD_WIDTH = "merging".length;

/** A theme color the footer and pane draw a status part in. */
export type Tone = "success" | "error" | "warning" | "merged" | "suggestion" | "claude" | "subtle";

export interface Part {
  text: string;
  tone: Tone;
}

/** The footer status, split so the pane can color each part. */
export interface Status {
  lead: Part | undefined;
  parts: Part[];
}

// `isBusy` is a turn running, which is the agent at work on the author's move.
const LEADS: Record<Ball, (isBusy: boolean) => Part | undefined> = {
  author: (isBusy) =>
    isBusy ? { text: "agent", tone: "claude" } : { text: "author", tone: "warning" },
  reviewer: () => ({ text: "review", tone: "suggestion" }),
  merging: () => ({ text: "merging", tone: "merged" }),
  ci: () => ({ text: "ci", tone: "subtle" }),
  none: () => undefined,
};

const BLOCKS: Record<Block, Part | undefined> = {
  conflict: { text: `${OCT.gitMerge}${OCT.x}`, tone: "error" },
  behind: { text: OCT.arrowDown, tone: "warning" },
  none: undefined,
};

const ENDED: Partial<Record<string, Part>> = {
  MERGED: { text: `${OCT.gitMerge} merged`, tone: "merged" },
  CLOSED: { text: `${OCT.gitPullRequestClosed} closed`, tone: "error" },
};

const CHECKS: Record<Phase, (snapshot: Snapshot) => Part | undefined> = {
  none: () => undefined,
  pending: (s) => ({ text: `${OCT.dotFill} ${s.total - s.pending}/${s.total}`, tone: "warning" }),
  passing: () => ({ text: OCT.checkCircle, tone: "success" }),
  failing: (s) => ({ text: `${OCT.xCircle} ${s.failed.length}`, tone: "error" }),
};

const TURNS: Record<Turn["turn"], (snapshot: Snapshot, waiting: string[]) => Part | undefined> = {
  author: () => ({ text: OCT.reply, tone: "warning" }),
  reviewer: (_, waiting) => ({ text: `${OCT.hourglass} ${waiting.length}`, tone: "suggestion" }),
  ready: () => ({ text: OCT.check, tone: "success" }),
  none: (s) =>
    s.reviewDecision === "REVIEW_REQUIRED" ? { text: OCT.eye, tone: "subtle" } : undefined,
};

function mergingPart(merging: Merging): Part | undefined {
  if (merging.kind === "queued") {
    return { text: `${OCT.gitMergeQueue} ${merging.position}`, tone: "merged" };
  }
  return merging.kind === "auto" ? { text: OCT.gitMerge, tone: "merged" } : undefined;
}

export function statusPartsOf(snapshot: Snapshot, isBusy = false, isStale = false): Status {
  const ended = ENDED[snapshot.state];
  if (ended !== undefined) {
    return { lead: undefined, parts: [ended] };
  }
  const turn = turnOf(snapshot);
  const parts = [
    BLOCKS[snapshot.block ?? "none"],
    CHECKS[snapshot.phase](snapshot),
    TURNS[turn.turn](snapshot, turn.waiting),
    snapshot.threads > 0
      ? { text: `${OCT.commentDiscussion} ${snapshot.threads}`, tone: "suggestion" as const }
      : undefined,
    mergingPart(snapshot.merging),
    isStale ? { text: OCT.alert, tone: "warning" as const } : undefined,
  ].filter((part) => part !== undefined);
  return { lead: LEADS[ballOf(snapshot)](isBusy), parts };
}

// The plain footer text, for a surface that reports no viewport.
export function statusOf(snapshot: Snapshot, isBusy = false, isStale = false): string {
  const { lead, parts } = statusPartsOf(snapshot, isBusy, isStale);
  const details = parts.map((part) => part.text).join(SEP);
  if (lead === undefined) {
    return details;
  }
  return details === "" ? lead.text : `${lead.text.padEnd(LEAD_WIDTH)} │ ${details}`;
}
