import type { EngineInterface } from "claude-code";
import { combine } from "./decide.ts";
import type { Promoted } from "./decide.ts";
import { parseMrUrl } from "./discover.ts";
import { messageOf } from "./message.ts";
import type { Named } from "./message.ts";
import { trustedOf, whereOf } from "./reading.ts";
import { isOpen } from "./snapshot.ts";
import type { Snapshot } from "./snapshot.ts";
import { emit } from "./tracking.ts";
import type { Tracked, Undelivered, Watch } from "./tracking.ts";

// A dropped injection is retried on later polls, up to this many attempts.
export const MAX_ATTEMPTS = 3;

export function namedOf(watch: Watch, t: Tracked, snapshot: Snapshot): Named | undefined {
  if (t.isBranch && watch.others.size === 0) {
    return undefined;
  }
  const ref = t.ref ?? parseMrUrl(snapshot.url);
  if (ref === undefined) {
    return undefined;
  }
  return { name: `${ref.projectPath}!${ref.iid}`, repo: `${ref.host}/${ref.projectPath}` };
}

async function inject(
  $: EngineInterface,
  watch: Watch,
  t: Tracked,
  snapshot: Snapshot,
  promoted: Promoted[],
  muted: string[],
  attempt: number,
): Promise<boolean> {
  const where = await whereOf($, t);
  const trusted = await trustedOf($, watch, where, snapshot, promoted);
  const text = messageOf(snapshot, promoted, trusted, namedOf(watch, t, snapshot));
  const kinds = promoted.map((d) => d.kind);
  const detail = {
    mr: snapshot.mr,
    head: snapshot.head,
    kinds,
    muted,
    chars: text.length,
    attempt,
  };
  try {
    const result = await $.prompt.submit({ text, wait: false });
    if (result.drop !== undefined) {
      emit($, "inject", { ...detail, dropped: result.drop }, false);
      return false;
    }
    emit($, "inject", detail);
    return true;
  } catch (error) {
    emit($, "inject", { ...detail, error: String(error) }, false);
    return false;
  }
}

interface Due {
  due: Promoted[];
  /** Blocks waiting on the forge to decide mergeability, kept unsent. */
  held: Promoted[];
}

// `decided` is this poll's own mergeability answer, before any carry-forward.
export function stillDue(
  undelivered: Undelivered | undefined,
  next: Snapshot,
  decided: Snapshot["block"],
): Due {
  if (undelivered === undefined) {
    return { due: [], held: [] };
  }
  const held: Promoted[] = [];
  const due = undelivered.decisions.flatMap((decision): Promoted[] => {
    if (decision.kind === "mr.merged") {
      return next.state === "merged" ? [decision] : [];
    }
    if (decision.kind === "mr.closed") {
      return next.state === "closed" ? [decision] : [];
    }
    if (!isOpen(next)) {
      return [];
    }
    if (decision.kind === "conflict" || decision.kind === "behind") {
      if (decided === undefined) {
        held.push(decision);
      }
      return decided === decision.kind ? [decision] : [];
    }
    if (decision.kind === "push.foreign") {
      return next.isHeadKnown ? [] : [decision];
    }
    if (decision.kind === "changes_requested") {
      return next.isChangesRequested ? [decision] : [];
    }
    if (decision.kind === "ci.passed") {
      return undelivered.head === next.head && next.phase === "passing" ? [decision] : [];
    }
    if (decision.kind !== "ci.failed") {
      return [decision];
    }
    if (undelivered.head !== next.head) {
      return [];
    }
    const failed = decision.failed.filter((label) => next.failed.includes(label));
    return failed.length > 0 ? [{ ...decision, failed }] : [];
  });
  return { due, held };
}

// A failed send joins whatever a poll that ran meanwhile left undelivered.
export async function send(
  $: EngineInterface,
  watch: Watch,
  t: Tracked,
  next: Snapshot,
  due: Promoted[],
  muted: string[],
  attempt: number,
  isCurrent: () => boolean,
): Promise<void> {
  const isSent = await inject($, watch, t, next, due, muted, attempt);
  if (!isCurrent() || isSent || attempt >= MAX_ATTEMPTS) {
    return;
  }
  const pending = t.undelivered;
  t.undelivered = {
    head: pending?.head ?? next.head,
    decisions: pending === undefined ? due : combine(due, pending.decisions),
    attempts: Math.max(attempt, pending?.attempts ?? 0),
  };
}
