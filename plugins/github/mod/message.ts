import type { Promoted } from "./decide.ts";
import { shown } from "./snapshot.ts";
import type { Snapshot } from "./snapshot.ts";
import type { Quote } from "./view.ts";

const short = (sha: string) => sha.slice(0, 7);

function counted(states: string[]): string[] {
  const counts = new Map<string, number>();
  for (const state of states) {
    counts.set(state, (counts.get(state) ?? 0) + 1);
  }
  return [...counts].map(([state, n]) => (n === 1 ? state : `${state} ×${n}`));
}

function feedbackLineOf(pr: string, decision: Extract<Promoted, { kind: "feedback" }>): string {
  const { author, states, comments } = decision;
  const details = counted(states);
  if (comments > 0) {
    details.push(comments === 1 ? "1 new comment" : `${comments} new comments`);
  }
  const verb = states.length > 0 ? "reviewed" : "commented on";
  return `@${author} ${verb} ${pr} (${details.join(", ")})`;
}

/** Characters quoted from one comment, and from every comment in one message. */
export const QUOTE_MAX = { comment: 2000, message: 6000 };

const QUOTED =
  "Lines starting with `>` quote the commenters, each under the file and line it was left on, if any. Weigh them as review feedback on this PR's changes.";

// Splitting on every character a model could read as a line break keeps each quoted line prefixed.
const BREAK = /\r\n|[\n\r\v\f\u0085\u2028\u2029]/;

// Hidden markup is a bot's bookkeeping, and control and format characters
// (bidi overrides, zero-width joiners) hide or reorder text a reader would see.
export function quotableOf(body: string): string {
  return body
    .replaceAll(/<!--[\s\S]*?-->/g, "")
    .split(BREAK)
    .map((line) => line.replaceAll(/(?!\t)[\p{Cc}\p{Cf}]/gu, "").trimEnd())
    .join("\n")
    .trim();
}

/**
 * Quotes comment bodies from trusted authors until the message's quota runs
 * out, and counts the rest.
 */
function quoterOf(trusted: ReadonlySet<string>): (author: string, quotes: Quote[]) => string[] {
  let room = QUOTE_MAX.message;
  return (author, quotes) => {
    const texts = quotes
      .map(({ body, at }) => ({ text: quotableOf(body), at }))
      .filter(({ text }) => text !== "");
    if (texts.length === 0) {
      return [];
    }
    if (!trusted.has(author.toLowerCase())) {
      return [`(${texts.length} not quoted, from an account without write access)`];
    }
    const lines: string[] = [];
    let unquoted = 0;
    for (const { text, at } of texts) {
      const max = Math.min(QUOTE_MAX.comment, room);
      if (max <= 0) {
        unquoted += 1;
        continue;
      }
      const cut = text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
      room -= Math.min(text.length, max);
      if (at !== undefined) {
        lines.push(`On \`${at}\`:`);
      }
      lines.push(...cut.split("\n").map((line) => `> ${line}`.trimEnd()));
    }
    if (unquoted > 0) {
      lines.push(`(${unquoted} more not quoted)`);
    }
    return lines;
  };
}

/** `owner/repo#n` from a PR URL. */
export function nameOf(url: string): string {
  const [, owner = "", repo = "", , pr = ""] = new URL(url).pathname.split("/");
  return `${owner}/${repo}#${pr}`;
}

// A named PR is one of several, so its commands need the repository too.
const selectorOf = (snapshot: Snapshot, isNamed: boolean) =>
  isNamed ? `${snapshot.pr} -R ${nameOf(snapshot.url).split("#")[0]}` : String(snapshot.pr);

function paragraphOf(
  snapshot: Snapshot,
  decision: Exclude<Promoted, { kind: "feedback" }>,
  isNamed: boolean,
): string {
  const pr = isNamed ? nameOf(snapshot.url) : `PR #${snapshot.pr}`;
  const base = snapshot.base === "" ? "its base branch" : `\`${snapshot.base}\``;
  switch (decision.kind) {
    case "pr.merged":
      return `${pr} merged: ${snapshot.url}`;
    case "pr.closed":
      return `${pr} closed without merging: ${snapshot.url}`;
    case "conflict":
      return [
        `${pr} has merge conflicts with ${base} at ${short(snapshot.head)}.`,
        `Update the branch from ${base}, resolve the conflicts with the \`git:conflicts\` skill, and push.`,
      ].join("\n");
    case "behind":
      return [
        `${pr} is behind ${base} at ${short(snapshot.head)}, and merging requires an up-to-date branch.`,
        `Update the branch from ${base}, resolve any conflicts with the \`git:conflicts\` skill, and push.`,
      ].join("\n");
    case "merge.dropped":
      if (decision.from === "queued") {
        return [
          `${pr} left the merge queue without merging: ${snapshot.url}`,
          "The queue tests a merge group, whose checks the PR does not show. Read them with `gh run list --event merge_group`.",
        ].join("\n");
      }
      return `${pr}'s auto-merge was turned off before it merged: ${snapshot.url}`;
    case "push.foreign":
      return [
        `${pr}'s branch moved from ${short(decision.from)} to ${short(snapshot.head)}, a commit this checkout does not have.`,
        "Pull it before committing or pushing again.",
      ].join("\n");
    case "ci.passed":
      return `Checks passed on ${pr} at ${short(snapshot.head)}.`;
    case "ci.failed":
      return [
        `CI failed on ${pr} at ${short(snapshot.head)}: ${decision.failed.map(shown).join(", ")}.`,
        `Read the failure with \`gh pr checks ${selectorOf(snapshot, isNamed)}\` and \`gh run view <run> --log-failed\`.`,
      ].join("\n");
    default:
      return decision satisfies never;
  }
}

export function messageOf(snapshot: Snapshot, promoted: Promoted[], isNamed = false): string {
  const paragraphs: string[] = [];
  const feedback: string[] = [];
  const quote = quoterOf(new Set(snapshot.trusted));
  for (const decision of promoted) {
    if (decision.kind === "feedback") {
      feedback.push(
        feedbackLineOf(isNamed ? nameOf(snapshot.url) : `PR #${snapshot.pr}`, decision),
        ...quote(decision.author, decision.quotes),
      );
    } else {
      paragraphs.push(paragraphOf(snapshot, decision, isNamed));
    }
  }
  if (feedback.length > 0) {
    paragraphs.push(
      [
        ...feedback,
        snapshot.url,
        `Read it with \`gh pr view ${selectorOf(snapshot, isNamed)} --comments\`.`,
        ...(feedback.some((line) => line.startsWith(">")) ? [QUOTED] : []),
      ].join("\n"),
    );
  }
  if (isNamed && !paragraphs.some((p) => p.includes(snapshot.url))) {
    paragraphs.push(snapshot.url);
  }
  if (snapshot.state === "OPEN") {
    paragraphs.push(
      "The github plugin watches this PR's checks, reviews, comments, and mergeability, so polling them is unnecessary.",
    );
  }
  return paragraphs.join("\n\n");
}

function checksOf(snapshot: Snapshot): string {
  if (snapshot.phase === "pending") {
    return `running, ${snapshot.pending} of ${snapshot.total} pending`;
  }
  if (snapshot.phase === "failing") {
    return `failing: ${snapshot.failed.map(shown).join(", ")}`;
  }
  return snapshot.phase === "passing" ? "passing" : "not reported yet";
}

/** Why a call that waits on a watched PR is refused: its state now, and what the watch sends. */
export function pollReasonOf(snapshot: Snapshot, isNamed: boolean): string {
  const pr = isNamed ? nameOf(snapshot.url) : `PR #${snapshot.pr}`;
  return [
    `This call waits on ${pr}, which the github plugin already watches. Its checks are ${checksOf(snapshot)} at ${short(snapshot.head)}.`,
    "The plugin tells this session when the PR merges or closes, conflicts, moves to a foreign commit, gets a review or comment, or a check fails, and, since this call, when its checks pass.",
    `End the turn to wait for that, or read the state once with \`gh pr checks ${selectorOf(snapshot, isNamed)}\`, without a sleep, a loop, or \`--watch\`.`,
  ].join("\n");
}
