import type { Timer } from "claude-code";
import type { Action } from "./actions.ts";
import type { Promoted } from "./decide.ts";
import { parsePrUrl } from "./discover.ts";
import type { Origin, PrRef } from "./discover.ts";
import type { Chip } from "./footer.tsx";
import type { Noise, Snapshot, Span } from "./snapshot.ts";
import type { Part } from "./status.ts";
import type { Extras } from "./view.ts";

export interface Undelivered {
  head: string;
  decisions: Promoted[];
  attempts: number;
}

/** One pull request the session watches, with its own caches, backoff and delivery. */
export interface Tracked {
  /** `host/owner/repo#n`, which a branch slot lacks until it finds a PR. */
  key: string | undefined;
  /** Where a PR away from the branch is read, before its first snapshot. */
  url: string | undefined;
  origin: Origin;
  /** Read through the session's checkout rather than by URL. */
  isBranch: boolean;
  snapshot: Snapshot | undefined;
  /** The last full read, before any carry-forward, which an unchanged probe repeats. */
  last: { cwd: string; branch: string; snapshot: Snapshot } | undefined;
  /** The last ETag per REST path the gate probes. */
  etags: Map<string, string>;
  /** When the last full read ran, which the gate forces again after a while. */
  fullAt: number;
  /** A refresh or a turn wants the next poll to skip every cache. */
  isFullDue: boolean;
  extras: { url: string; extras: Extras } | undefined;
  undelivered: Undelivered | undefined;
  /** What was muted since the last send, which the next send logs beside it. */
  held: string[];
  /** Sends still waiting on the engine, which hold an ended PR in place. */
  sending: number;
  error: string | undefined;
  /** Failed polls in a row, which stretch the wait so a rate limit can reset. */
  errors: number;
  polledAt: number;
  due: number;
  pollingSince: number | undefined;
  /** Counts polls started, so one that a stuck poll's successor overtook is discarded. */
  polls: number;
  /** Unchanged polls in a row. */
  streak: number;
  /** Why the last poll found no PR, and on which branch. */
  none: string | undefined;
  /** Polls that found the PR ended with nothing left to send. */
  endedPolls: number;
  /** A refused poll waits on this PR, so its checks passing is sent too. */
  isAwaited: boolean;
}

interface Ended {
  key: string;
  url: string;
  pr: number;
  state: string;
}

export interface Watch {
  branch: Tracked;
  others: Map<string, Tracked>;
  /** PRs retired after they ended, which the pane lists until session end. */
  ended: Ended[];
  /** The login per host, to tell the viewer's own feedback apart. */
  me: Map<string, string>;
  noise: Noise;
  ticker: Timer | undefined;
  tickedAt: number | undefined;
  /** This session's turns by id, any agent's, to tell its posts from the person's. */
  turns: Map<string, Span>;
  /** What the footer draws, and the plain text a surface without a viewport gets. */
  footer: { chips: Chip[]; tail: string } | undefined;
  isMutedOpen: boolean;
  /** The pane's selected PR, armed merge, running action, and last outcome, by PR URL. */
  selected: string | undefined;
  armed: { url: string; timer: Timer } | undefined;
  acting: { url: string; action: Action } | undefined;
  notice: { url: string; part: Part } | undefined;
  generation: number;
  isStopped: boolean;
}

/** A probe that matched the last read, one that missed and read in full, or no probe. */
type Via = "hit" | "miss" | "full";

export type Read =
  | { kind: "none"; reason: string; branch: string }
  | {
      kind: "pr";
      snapshot: Snapshot;
      read: Via;
      changed: string[] | undefined;
      /** What the read caches, kept only if no newer poll overtook it. */
      cache: Pick<Tracked, "last" | "etags">;
    };

export function trackedOf(origin: Origin, isBranch: boolean, ref?: PrRef): Tracked {
  return {
    key: ref?.key,
    url: ref?.url,
    origin,
    isBranch,
    snapshot: undefined,
    last: undefined,
    etags: new Map(),
    fullAt: 0,
    isFullDue: false,
    extras: undefined,
    undelivered: undefined,
    held: [],
    sending: 0,
    error: undefined,
    errors: 0,
    polledAt: 0,
    due: 0,
    pollingSince: undefined,
    polls: 0,
    streak: 0,
    none: undefined,
    endedPolls: 0,
    isAwaited: false,
  };
}

export const entriesOf = (watch: Watch): Tracked[] => [watch.branch, ...watch.others.values()];

export const isLive = (watch: Watch, t: Tracked): boolean =>
  t === watch.branch || (t.key !== undefined && watch.others.get(t.key) === t);

export const keyOf = (url: string): string => parsePrUrl(url)?.key ?? url;

// Several PRs, or one away from the branch, need their repository named.
export const isNamedOf = (watch: Watch, t: Tracked): boolean =>
  !t.isBranch || watch.others.size > 0;

// Any running turn, the main agent's or a subagent's, is the agent at work.
export const isBusy = (watch: Watch): boolean =>
  [...watch.turns.values()].some(([, end]) => end === undefined);
