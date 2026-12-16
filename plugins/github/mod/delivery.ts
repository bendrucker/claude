import type { EngineInterface } from "claude-code";
import { combine } from "./decide.ts";
import type { Promoted } from "./decide.ts";
import { emit } from "./emit.ts";
import { messageOf } from "./message.ts";
import type { Snapshot } from "./snapshot.ts";
import { isNamedOf } from "./tracking.ts";
import type { Tracked, Undelivered, Watch } from "./tracking.ts";

// A dropped injection is retried on later polls, up to this many attempts.
export const MAX_ATTEMPTS = 3;

async function inject(
  $: EngineInterface,
  snapshot: Snapshot,
  promoted: Promoted[],
  muted: string[],
  attempt: number,
  isNamed: boolean,
): Promise<boolean> {
  const text = messageOf(snapshot, promoted, isNamed);
  const kinds = promoted.map((d) => d.kind);
  const detail = {
    pr: snapshot.pr,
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
    if (decision.kind === "pr.merged") {
      return next.state === "MERGED" ? [decision] : [];
    }
    if (decision.kind === "pr.closed") {
      return next.state === "CLOSED" ? [decision] : [];
    }
    if (next.state !== "OPEN") {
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
  t.sending += 1;
  const isSent = await inject($, next, due, muted, attempt, isNamedOf(watch, t));
  t.sending -= 1;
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
