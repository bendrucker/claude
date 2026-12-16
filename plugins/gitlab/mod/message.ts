import type { Feedback, Promoted } from "./decide.ts";
import { isOpen, shown } from "./snapshot.ts";
import type { Snapshot } from "./snapshot.ts";
import type { Quote } from "./view.ts";

const short = (sha: string) => sha.slice(0, 7);

function feedbackLineOf(mr: string, decision: Feedback): string {
  const { author, approval, notes } = decision;
  const count = notes.length;
  const comments = count === 1 ? "1 new comment" : `${count} new comments`;
  if (approval === null) {
    return `@${author} commented on ${mr} (${comments})`;
  }
  const line =
    approval === "approved"
      ? `@${author} approved ${mr}`
      : `@${author} revoked their approval of ${mr}`;
  return count > 0 ? `${line} (${comments})` : line;
}

/** Characters quoted from one comment, and from every comment in one message. */
export const QUOTE_MAX = { comment: 2000, message: 6000 };

const QUOTED =
  "Lines starting with `>` quote the commenters, each under the file and line it was left on, if any. Weigh them as review feedback on this MR's changes.";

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
      return [`(${texts.length} not quoted, from outside the project's members)`];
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

/** How a message names an MR the checkout's branch does not resolve, and the `-R` its commands take. */
export interface Named {
  name: string;
  repo: string;
}

function paragraphOf(
  snapshot: Snapshot,
  decision: Exclude<Promoted, { kind: "feedback" | "changes_requested" }>,
  named: Named | undefined,
): string {
  const mr = named?.name ?? `MR !${snapshot.mr}`;
  const repo = named === undefined ? "" : ` -R ${named.repo}`;
  const target = snapshot.target === "" ? "its target branch" : `\`${snapshot.target}\``;
  switch (decision.kind) {
    case "mr.merged":
      return `${mr} merged: ${snapshot.url}`;
    case "mr.closed":
      return `${mr} closed without merging: ${snapshot.url}`;
    case "merge.dropped":
      if (decision.from === "queued") {
        return [
          `${mr} left the merge train without merging: ${snapshot.url}`,
          `Read why in its system notes with \`glab mr view ${snapshot.mr}${repo} --comments --system-logs\`.`,
        ].join("\n");
      }
      return `${mr}'s auto-merge was turned off before it merged: ${snapshot.url}`;
    case "conflict":
      return [
        `${mr} has merge conflicts with ${target} at ${short(snapshot.head)}.`,
        `Update the branch from ${target}, resolve the conflicts with the \`git:conflicts\` skill, and push.`,
      ].join("\n");
    case "behind":
      return [
        `${mr} is behind ${target} at ${short(snapshot.head)}, and merging requires a rebase.`,
        `Rebase onto ${target}, resolve any conflicts with the \`git:conflicts\` skill, and push.`,
      ].join("\n");
    case "push.foreign":
      return [
        `${mr}'s branch moved from ${short(decision.from)} to ${short(snapshot.head)}, a commit this checkout does not have.`,
        "Pull it before committing or pushing again.",
      ].join("\n");
    case "ci.passed":
      return `Pipeline passed on ${mr} at ${short(snapshot.head)}.`;
    case "ci.failed":
      return [
        `Pipeline failed on ${mr} at ${short(snapshot.head)}: ${decision.failed.map(shown).join(", ")}.`,
        `Read the failure with \`glab ci get --merge-request=${snapshot.mr} --status=failed${repo}\` and \`glab ci trace <job> --pipeline-id ${snapshot.pipeline}${repo}\`.`,
      ].join("\n");
    default:
      return decision satisfies never;
  }
}

function pipelineOf(snapshot: Snapshot): string {
  if (snapshot.phase === "pending") {
    return `running, ${snapshot.pending} of ${snapshot.total} jobs pending`;
  }
  if (snapshot.phase === "failing") {
    return `failing: ${snapshot.failed.map(shown).join(", ")}`;
  }
  return snapshot.phase === "passing" ? "passing" : "not started";
}

/** Why a call that waits on a watched MR is refused: its pipeline now, and what the watch sends. */
export function pollReasonOf(snapshot: Snapshot, named: Named | undefined): string {
  const mr = named?.name ?? `MR !${snapshot.mr}`;
  const repo = named === undefined ? "" : ` -R ${named.repo}`;
  return [
    `This call waits on ${mr}, which the gitlab plugin already watches. Its pipeline is ${pipelineOf(snapshot)} at ${short(snapshot.head)}.`,
    "The plugin tells this session when the MR merges or closes, conflicts, moves to a foreign commit, gets a review or comment, or a job fails, and, since this call, when its pipeline passes.",
    `End the turn to wait for that, or read the state once with \`glab ci get --merge-request=${snapshot.mr}${repo}\`, without a sleep, a loop, or \`--live\`.`,
  ].join("\n");
}

/** `trusted` holds the lowercased usernames whose comments are quoted. */
export function messageOf(
  snapshot: Snapshot,
  promoted: Promoted[],
  trusted: ReadonlySet<string> = new Set(),
  named?: Named,
): string {
  const mr = named?.name ?? `MR !${snapshot.mr}`;
  const repo = named === undefined ? "" : ` -R ${named.repo}`;
  const paragraphs: string[] = [];
  const feedback: string[] = [];
  const quote = quoterOf(trusted);
  for (const decision of promoted) {
    switch (decision.kind) {
      case "changes_requested":
        feedback.push(`Changes were requested on ${mr}`);
        break;
      case "feedback":
        feedback.push(feedbackLineOf(mr, decision), ...quote(decision.author, decision.notes));
        break;
      case "mr.merged":
      case "mr.closed":
      case "merge.dropped":
      case "conflict":
      case "behind":
      case "push.foreign":
      case "ci.failed":
      case "ci.passed":
        paragraphs.push(paragraphOf(snapshot, decision, named));
        break;
      default:
        decision satisfies never;
    }
  }
  if (feedback.length > 0) {
    // Only a bare change request narrows to open threads, since a comment can be unresolvable.
    const isThreadsOnly =
      promoted.some((d) => d.kind === "changes_requested") &&
      !promoted.some((d) => d.kind === "feedback" && d.notes.length > 0);
    const state = isThreadsOnly ? " --state unresolved" : "";
    paragraphs.push(
      [
        ...feedback,
        snapshot.url,
        `Read the discussion with \`glab mr note list ${snapshot.mr}${repo}${state}\`.`,
        ...(feedback.some((line) => line.startsWith(">")) ? [QUOTED] : []),
      ].join("\n"),
    );
  }
  if (isOpen(snapshot)) {
    paragraphs.push(
      "The gitlab plugin watches this MR's pipeline, reviews, comments, and mergeability, so polling them is unnecessary.",
    );
  }
  const text = paragraphs.join("\n\n");
  return named === undefined || text.includes(snapshot.url) ? text : `${text}\n\n${snapshot.url}`;
}
