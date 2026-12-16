import { isBlocked } from "./decide.ts";
import { isOpen, turnOf } from "./snapshot.ts";
import type { Block, Merging, Phase, Snapshot, Turn } from "./snapshot.ts";

/** Whom the MR waits on, which leads the footer. */
type Ball = "author" | "reviewer" | "merging" | "ci" | "none";

// Anything the author can fix outranks a reviewer, who outranks a merge that
// would wait on them anyway. An approval nobody was asked for, or a green MR
// nothing will merge, is the author's.
function ballOf(snapshot: Snapshot): Ball {
  if (!isOpen(snapshot)) {
    return "none";
  }
  if (snapshot.state === "locked") {
    return "merging";
  }
  const { turn } = turnOf(snapshot);
  const isFixable = isBlocked(snapshot.block) || snapshot.phase === "failing";
  const isUnasked = turn === "none" && snapshot.approvalsLeft > 0;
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

// Nerd Font Octicons, keyed by glyph name: nf-oct-git_merge is gitMerge.
export const OCT = {
  alert: "\u{f421}",
  arrowDown: "\u{f433}",
  check: "\u{f42e}",
  checkCircle: "\u{f49e}",
  commentDiscussion: "\u{f442}",
  dotFill: "\u{f444}",
  eye: "\u{f441}",
  gitMerge: "\u{f419}",
  gitMergeQueue: "\u{f4db}",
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

/** A theme color the pane draws a status part in; the footer tail is dim text only. */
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
  merged: { text: `${OCT.gitMerge} merged`, tone: "merged" },
  closed: { text: `${OCT.gitPullRequestClosed} closed`, tone: "error" },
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
  none: ({ approvalsLeft: left }) =>
    left > 0 ? { text: `${OCT.eye} ${left}`, tone: "subtle" } : undefined,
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

/** The footer status as plain text, for a surface that draws only the dim tail. */
export function statusOf(snapshot: Snapshot, isBusy = false, isStale = false): string {
  const { lead, parts } = statusPartsOf(snapshot, isBusy, isStale);
  const details = parts.map((part) => part.text).join(SEP);
  if (lead === undefined) {
    return details;
  }
  return details === "" ? lead.text : `${lead.text.padEnd(LEAD_WIDTH)} │ ${details}`;
}
