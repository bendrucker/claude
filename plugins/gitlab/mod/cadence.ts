import type { EngineInterface } from "claude-code";
import { isOpen } from "./snapshot.ts";
import type { Snapshot } from "./snapshot.ts";
import { emit } from "./tracking.ts";
import type { Tracked } from "./tracking.ts";

export const POLL_MS = {
  pending: 60_000,
  settled: 180_000,
  idle: 120_000,
  closed: 600_000,
  error: 300_000,
} as const;

// One ticker polls whenever the wall-clock due time has passed, so a sleep or a
// lost dispatch delays the watch by at most a tick instead of ending it.
export const TICK_MS = 60_000;
// The wait after each further unchanged poll, until a change or a turn.
export const QUIET_MS = [3, 6, 12, 30, 60, 120].map((minutes) => minutes * 60_000);
export const BACKOFF_CAP_MS = QUIET_MS.at(-1) ?? 0;
// An MR opened elsewhere shows up within this long, even on an idle session.
export const IDLE_CAP_MS = 10 * 60_000;
// A gap this long between ticks means the host slept or the ticker died.
export const LATE_MS = 3 * TICK_MS;
// A poll in flight this long lost a dispatch, so the next tick polls anyway.
export const STUCK_MS = 5 * 60_000;
// A resolved thread may leave updated_at alone, so a full read runs this often.
export const FULL_EVERY_MS = 30 * 60_000;

// Tracked MRs due on one tick are polled this many at a time.
export const POLL_WIDTH = 2;

function delayOf(snapshot: Snapshot | undefined, streak: number): number {
  const quiet = QUIET_MS[Math.min(streak, QUIET_MS.length) - 1] ?? 0;
  if (snapshot === undefined) {
    return Math.max(POLL_MS.idle, Math.min(quiet, IDLE_CAP_MS));
  }
  if (!isOpen(snapshot)) {
    return Math.max(POLL_MS.closed, quiet);
  }
  // A job still running or a merge in flight lands soon, whatever came before it.
  if (snapshot.phase === "pending" || snapshot.pending > 0) {
    return POLL_MS.pending;
  }
  if (snapshot.merging.kind !== "none" || snapshot.state === "locked") {
    return POLL_MS.settled;
  }
  return Math.max(POLL_MS.settled, quiet);
}

// The streak is kept per MR in session state, so a hot reload resumes the backoff.
export async function streakOf($: EngineInterface, snapshot: Snapshot): Promise<number> {
  const { value } = await $.state.get({ plugin: "gitlab", key: "quiet", id: snapshot.url });
  return value ?? 0;
}

export function schedule($: EngineInterface, t: Tracked, streak: number, cause: string): void {
  const was = delayOf(t.snapshot, t.streak);
  const delay = delayOf(t.snapshot, streak);
  if (delay !== was) {
    const detail = { mr: t.snapshot?.mr, streak, delayMs: delay };
    if (streak > 0) {
      emit($, "poll.backoff", detail);
    } else {
      emit($, "poll.reset", { ...detail, cause, fromMs: was });
    }
  }
  const url = t.snapshot?.url;
  if (url !== undefined && streak !== t.streak) {
    void $.state.set({ plugin: "gitlab", key: "quiet", id: url }, streak);
  }
  t.streak = streak;
  t.due = t.polledAt + delay;
}

// Logs each newly muted item, marking those already there when the MR is first seen.
export function mute(
  $: EngineInterface,
  t: Tracked,
  prev: Snapshot | undefined,
  next: Snapshot,
): void {
  const seen = new Set(prev?.muted.map((m) => m.id));
  const fresh = next.muted.filter((m) => !seen.has(m.id));
  const baseline = prev === undefined ? { baseline: true } : {};
  for (const m of fresh) {
    emit($, "muted", { mr: next.mr, head: next.head, ...baseline, ...m });
  }
  if (prev !== undefined) {
    t.held.push(...fresh.map((m) => m.id));
  }
}
