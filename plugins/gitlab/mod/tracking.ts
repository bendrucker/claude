import type { EngineInterface, Timer } from "claude-code";
import type { GitlabTracked } from "../types/index.d.ts";
import type { Promoted } from "./decide.ts";
import { parseMrUrl } from "./discover.ts";
import type { MrRef } from "./discover.ts";
import { tailOf } from "./footer.tsx";
import type { Entry } from "./footer.tsx";
import type { View } from "./pane.tsx";
import type { Merging, Noise, Snapshot, Span } from "./snapshot.ts";
import type { Approvals, Discussion, Job, Note, Reviewer } from "./view.ts";

const MOD = "gitlab";

export type Origin = "branch" | "created" | "pushed" | "manual";

export interface Undelivered {
  head: string;
  decisions: Promoted[];
  attempts: number;
}

/** The reads beside the MR view, kept while the gate on that view holds. */
export interface Feedback {
  gate: string;
  approvals: Approvals;
  notes: Note[];
  discussions: Discussion[];
  jobs: Job[];
}

/** The last answer to a GraphQL read, and the key that refetches it. */
export interface Held<T> {
  key?: string;
  value?: T;
  /** The key whose read failed, and when, so the next polls skip refetching it. */
  failedKey?: string | undefined;
  failedAt?: number;
}

export interface Tracked {
  /** Where an MR off the branch is read from, undefined for the branch slot. */
  ref: MrRef | undefined;
  origin: Origin;
  isBranch: boolean;
  snapshot: Snapshot | undefined;
  feedback: Feedback | undefined;
  /** When approvals, notes, and jobs were last read in full. */
  fullAt: number;
  /** A refresh or a turn wants the next poll to skip every cache. */
  isFullDue: boolean;
  /** The last review state read, refetched only when `key` changes. */
  graphs: { reviewers: Held<Reviewer[]>; merging: Held<Merging> };
  undelivered: Undelivered | undefined;
  /** What was muted since the last send, which the next send logs beside it. */
  held: string[];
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
  branch: string | undefined;
  /** Why the slot's last poll found no MR, and on which branch. */
  none: string | undefined;
  /** A refused poll waits on this MR, so its pipeline passing is sent too. */
  isAwaited: boolean;
}

export interface Watch {
  /** The MR the checkout's branch resolves to, re-resolved on each poll. */
  slot: Tracked;
  /** Every other tracked MR, by `host/projectPath!iid`. */
  others: Map<string, Tracked>;
  /** MRs that merged or closed and stopped being tracked, for the pane. */
  ended: Snapshot[];
  /** The session's username on each host, `""` for the checkout's. */
  me: Map<string, string>;
  /** Whether each `projectId/username` has at least Reporter access, kept for the session. */
  members: Map<string, boolean>;
  noise: Noise;
  ticker: Timer | undefined;
  tickedAt: number | undefined;
  /** This session's turns by id, any agent's, to tell its notes from the person's. */
  turns: Map<string, Span>;
  line: string | undefined;
  /** The footer layout last drawn, so each change is logged once. */
  fits: string | undefined;
  isMutedOpen: boolean;
  generation: number;
  isStopped: boolean;
}

export interface Where {
  cwd: string;
  host: string[];
}

/** A gate that matched the last read, one that missed and read in full, or no gate. */
export type Via = "hit" | "miss" | "full";

export type Polled =
  | { kind: "none"; reason: string; branch: string }
  | {
      kind: "mr";
      snapshot: Snapshot;
      branch: string | undefined;
      read: Via;
      /** What the read caches, kept only if no newer poll overtook it. */
      feedback?: Feedback;
    };

export function trackedOf(ref: MrRef | undefined, origin: Origin): Tracked {
  return {
    ref,
    origin,
    isBranch: ref === undefined,
    snapshot: undefined,
    feedback: undefined,
    fullAt: 0,
    isFullDue: false,
    graphs: { reviewers: {}, merging: {} },
    undelivered: undefined,
    held: [],
    error: undefined,
    errors: 0,
    polledAt: 0,
    due: 0,
    pollingSince: undefined,
    polls: 0,
    streak: 0,
    branch: undefined,
    none: undefined,
    isAwaited: false,
  };
}

export const allOf = (watch: Watch): Tracked[] => [watch.slot, ...watch.others.values()];

export const keyOf = (snapshot: Snapshot): string =>
  parseMrUrl(snapshot.url)?.key ?? `${snapshot.projectId}!${snapshot.mr}`;

// Any running turn, the main agent's or a subagent's, is the agent at work.
export const isBusy = (watch: Watch): boolean =>
  [...watch.turns.values()].some(([, end]) => end === undefined);

export function entriesOf(watch: Watch): Entry[] {
  return allOf(watch).flatMap((t) =>
    t.snapshot === undefined
      ? []
      : [{ snapshot: t.snapshot, isBranch: t.isBranch, isStale: t.error !== undefined }],
  );
}

export function render($: EngineInterface, watch: Watch): void {
  const tail = tailOf(entriesOf(watch), isBusy(watch));
  const line = tail === "" ? undefined : tail;
  if (line === watch.line) {
    return;
  }
  watch.line = line;
  $.ui.invalidate("ui.render");
}

// Event detail carries domain interfaces, which have no index signature to match `Json`.
export function emit(
  $: EngineInterface,
  event: string,
  // oxlint-disable-next-line quality/no-unsafe-dictionary-type
  detail: Record<string, unknown>,
  ok = true,
  ms?: number,
): void {
  const entry = { mod: MOD, event, ok, detail };
  void $.modEvents.emit(ms === undefined ? entry : { ...entry, ms });
}

// The tracked MRs per session in the plugin's store, so a resumed session keeps them.
const STORE_KEY = "tracked";
const STORE_TTL = 7 * 24 * 60 * 60 * 1000;

type Kept = GitlabTracked[number];
type Stored = Record<string, { at: number; mrs: Kept[] }>;

const isKept = (value: unknown): value is Kept =>
  typeof value === "object" &&
  value !== null &&
  "url" in value &&
  typeof value.url === "string" &&
  "origin" in value &&
  (value.origin === "created" || value.origin === "pushed" || value.origin === "manual");

const isStored = (value: unknown): value is Stored =>
  typeof value === "object" &&
  value !== null &&
  Object.values(value).every(
    (entry: unknown) =>
      typeof entry === "object" &&
      entry !== null &&
      "at" in entry &&
      typeof entry.at === "number" &&
      "mrs" in entry &&
      Array.isArray(entry.mrs) &&
      entry.mrs.every(isKept),
  );

async function storedOf($: EngineInterface): Promise<Stored> {
  const value = await $.store.get(STORE_KEY);
  return isStored(value) ? value : {};
}

export const viewOf = (watch: Watch): View => ({
  mrs: allOf(watch).map((t) => ({
    snapshot: t.snapshot,
    none: t.none,
    polledAt: t.polledAt,
    due: t.due,
    error: t.error,
    isBranch: t.isBranch,
    isPolling: t.pollingSince !== undefined,
  })),
  ended: watch.ended,
  isMutedOpen: watch.isMutedOpen,
  isBusy: isBusy(watch),
});

export async function persist($: EngineInterface, watch: Watch): Promise<void> {
  const kept = allOf(watch).flatMap((t) => {
    const url = t.ref?.url ?? t.snapshot?.url;
    return t.origin === "branch" || url === undefined ? [] : [{ url, origin: t.origin }];
  });
  await $.state.set({ plugin: "gitlab", key: "tracked" }, kept);
  try {
    const [id, now, stored] = await Promise.all([$.session.id(), $.clock.now(), storedOf($)]);
    const fresh = Object.entries(stored).filter(
      ([key, entry]) => key !== id && now - entry.at < STORE_TTL,
    );
    const next: Stored = Object.fromEntries(fresh);
    if (kept.length > 0) {
      next[id] = { at: now, mrs: kept };
    }
    await $.store.set(STORE_KEY, next);
  } catch (error) {
    emit($, "store.error", { op: "set", error: String(error) }, false);
  }
}

async function keptOf($: EngineInterface): Promise<Kept[]> {
  try {
    return (await storedOf($))[await $.session.id()]?.mrs ?? [];
  } catch (error) {
    emit($, "store.error", { op: "get", error: String(error) }, false);
    return [];
  }
}

export async function restore($: EngineInterface, watch: Watch): Promise<void> {
  const { value = [] } = await $.state.get({ plugin: "gitlab", key: "tracked" });
  const kept = value.length > 0 ? value : await keptOf($);
  for (const { url, origin } of kept) {
    const ref = parseMrUrl(url);
    if (ref !== undefined && !watch.others.has(ref.key)) {
      watch.others.set(ref.key, trackedOf(ref, origin));
    }
  }
}
