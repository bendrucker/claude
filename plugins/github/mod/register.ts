import type { EngineInterface, On, PluginOptions } from "claude-code";
import { ARM_MS, merge, mergeModeOf, rerunFailed } from "./actions.ts";
import type { Action } from "./actions.ts";
import {
  BACKOFF_CAP_MS,
  LATE_MS,
  mute,
  PARALLEL,
  POLL_MS,
  schedule,
  streakOf,
  STUCK_MS,
  TICK_MS,
} from "./cadence.ts";
import { awaitedOf, baselineOf, combine, decide, ownedOf, turnOf } from "./decide.ts";
import type { Promoted } from "./decide.ts";
import { send, stillDue } from "./delivery.ts";
import { bashOf, parsePrCommand, parsePrUrl, prUrlsOf } from "./discover.ts";
import type { Origin, PrRef } from "./discover.ts";
import { emit, MOD } from "./emit.ts";
import { drawFooter } from "./footer.tsx";
import type { Chip } from "./footer.tsx";
import { nameOf, pollReasonOf } from "./message.ts";
import { detailedIndexOf, drawPane, MERGE, MUTED, PANE, REFRESH, RERUN, SELECT } from "./pane.tsx";
import type { Seen } from "./pane.tsx";
import { commandOf, isRepoOf, pollOf } from "./poll.ts";
import type { Target } from "./poll.ts";
import { readPr } from "./reading.ts";
import { noiseOf } from "./snapshot.ts";
import type { Snapshot } from "./snapshot.ts";
import { OCT, statusOf, statusPartsOf } from "./status.ts";
import { entriesOf, isBusy, isLive, isNamedOf, keyOf, trackedOf } from "./tracking.ts";
import type { Read, Tracked, Watch } from "./tracking.ts";

export { IDLE_CAP_MS, PARALLEL, POLL_MS, QUIET_MS, TICK_MS } from "./cadence.ts";
export { MAX_ATTEMPTS } from "./delivery.ts";

// /clear and /resume keep the process running, so the watch continues.
const CONTINUING = new Set(["clear", "resume"]);

const needsAuthorOf = (t: Tracked, lead: { text: string } | undefined) =>
  t.snapshot?.state === "OPEN" && (lead?.text === "author" || lead?.text === "agent");

// The branch PR leads, then the rest by number.
function shownOf(watch: Watch): Tracked[] {
  const others = [...watch.others.values()]
    .filter((t) => t.snapshot !== undefined)
    .toSorted((a, b) => (a.snapshot?.pr ?? 0) - (b.snapshot?.pr ?? 0));
  return watch.branch.snapshot === undefined ? others : [watch.branch, ...others];
}

// The PR that most needs the author gets the pane's full detail.
function seenOf(watch: Watch): Seen {
  const busy = isBusy(watch);
  const rank = (t: Tracked) => {
    const lead = t.snapshot && statusPartsOf(t.snapshot, busy).lead;
    if (needsAuthorOf(t, lead)) {
      return 0;
    }
    return t.isBranch ? 1 : 2;
  };
  const shown = shownOf(watch).toSorted((a, b) => rank(a) - rank(b));
  const all = entriesOf(watch);
  return {
    prs: shown.flatMap((t) =>
      t.snapshot === undefined
        ? []
        : [{ snapshot: t.snapshot, error: t.error, isBranch: t.isBranch }],
    ),
    none: watch.branch.none,
    ended: watch.ended.map((pr) => ({ url: pr.url, name: nameOf(pr.url), state: pr.state })),
    polledAt: Math.max(...all.map((t) => t.polledAt)),
    due: Math.min(...all.map((t) => t.due)),
    isMutedOpen: watch.isMutedOpen,
    isBusy: busy,
    isPolling: all.some((t) => t.pollingSince !== undefined),
    selected: watch.selected,
    armed: watch.armed?.url,
    acting: watch.acting,
    notice: watch.notice,
  };
}

// Claude Code's own footer badge links the branch's open github.com PR.
function isBadged(t: Tracked, s: Snapshot): boolean {
  return t.isBranch && s.state === "OPEN" && new URL(s.url).host === "github.com";
}

function render($: EngineInterface, watch: Watch) {
  const busy = isBusy(watch);
  const shown = shownOf(watch);
  const chips = shown.flatMap((t): Chip[] => {
    const s = t.snapshot;
    if (s === undefined || t.key === undefined) {
      return [];
    }
    const { lead, parts } = statusPartsOf(s, busy, t.error !== undefined);
    const needsAuthor = needsAuthorOf(t, lead);
    return [
      {
        key: t.key,
        pr: s.pr,
        url: s.url,
        lead,
        parts,
        needsAuthor,
        isBranch: t.isBranch,
        isLabelled: !isBadged(t, s),
      },
    ];
  });
  const lone = shown.length === 1 && shown[0]?.isBranch === true;
  const tail = shown
    .map((t) => {
      if (t.snapshot === undefined) {
        return "";
      }
      const status = statusOf(t.snapshot, busy, t.error !== undefined);
      return lone ? status : `#${t.snapshot.pr} ${status}`;
    })
    .join(" · ");
  const footer = chips.length === 0 ? undefined : { chips, tail };
  if (JSON.stringify(footer) === JSON.stringify(watch.footer)) {
    return;
  }
  watch.footer = footer;
  $.ui.invalidate("ui.render");
}

function persist($: EngineInterface, watch: Watch): void {
  const kept = entriesOf(watch).flatMap((t) =>
    t.origin === "branch" || t.snapshot === undefined
      ? []
      : [{ url: t.snapshot.url, origin: t.origin }],
  );
  void $.state.set({ plugin: "github", key: "tracked" }, kept);
}

interface Applied {
  isTracked: boolean;
  isChanged: boolean;
}

function apply(
  $: EngineInterface,
  watch: Watch,
  t: Tracked,
  read: Read,
  isCurrent: () => boolean,
): Applied {
  if (read.kind === "none") {
    const prev = t.snapshot;
    const none = `${read.reason} ${read.branch}`;
    const isChanged = prev !== undefined || none !== t.none;
    if (isChanged) {
      emit($, "pr.none", { reason: read.reason, branch: read.branch, from: prev?.pr });
    }
    t.none = none;
    t.key = undefined;
    t.snapshot = undefined;
    t.held = [];
    t.undelivered = undefined;
    render($, watch);
    return { isTracked: false, isChanged };
  }
  t.none = undefined;
  const prev = t.snapshot;
  const isSamePr = prev !== undefined && prev.url === read.snapshot.url;
  // An undecided poll keeps the last answer, so a recompute does not re-announce a block.
  const decided = read.snapshot.block;
  const next =
    isSamePr && decided === undefined ? { ...read.snapshot, block: prev.block } : read.snapshot;
  let due: Promoted[];
  let attempt = 1;
  let isChanged = true;
  if (!isSamePr) {
    t.key = keyOf(next.url);
    emit($, "pr.tracked", {
      pr: next.pr,
      head: next.head,
      phase: next.phase,
      state: next.state,
      origin: t.origin,
    });
    t.undelivered = undefined;
    t.held = [];
    t.endedPolls = 0;
    t.isAwaited = false;
    mute($, t, undefined, next);
    due = baselineOf(next);
    for (const { action, ...detail } of due) {
      emit($, action, { pr: next.pr, head: next.head, baseline: true, ...detail });
    }
  } else {
    mute($, t, prev, next);
    const raw = decide(prev, next);
    const decisions = t.isAwaited ? awaitedOf(raw) : raw;
    for (const { action, ...detail } of decisions) {
      emit($, action, { pr: next.pr, head: next.head, ...detail });
    }
    isChanged = decisions.length > 0 || statusOf(next) !== statusOf(prev);
    const fresh = decisions.filter((d): d is Promoted => d.action === "promote");
    const still = stillDue(t.undelivered, next, decided);
    attempt = fresh.length > 0 ? 1 : (t.undelivered?.attempts ?? 0) + 1;
    t.undelivered =
      still.held.length > 0
        ? { head: next.head, decisions: still.held, attempts: attempt - 1 }
        : undefined;
    due = combine(still.due, fresh);
  }
  const turn = turnOf(next);
  if (!isSamePr || JSON.stringify(turn) !== JSON.stringify(turnOf(prev))) {
    emit($, "review.turn", { pr: next.pr, head: next.head, ...turn });
  }
  t.snapshot = next;
  render($, watch);
  if (next.state !== "OPEN" || due.some((d) => d.kind === "ci.passed" || d.kind === "ci.failed")) {
    t.isAwaited = false;
  }
  const { sent, withheld } = ownedOf(next, due);
  for (const { action, ...detail } of withheld) {
    emit($, "withheld", { pr: next.pr, head: next.head, ...detail });
  }
  // The send resolves when the prompt reaches the model, so the next poll is not held on it.
  if (sent.length > 0) {
    void send($, watch, t, next, sent, t.held, attempt, isCurrent);
    t.held = [];
  }
  return { isTracked: !isSamePr, isChanged };
}

// A branch slot holding a PR tracked for another reason hands it back to the
// tracked list, and starts over empty.
function detach(watch: Watch): Tracked {
  const t = watch.branch;
  if (t.key !== undefined) {
    watch.others.set(t.key, t);
  }
  t.isBranch = false;
  t.last = undefined;
  watch.branch = trackedOf("branch", true);
  return watch.branch;
}

/** The entry a branch read lands on, so one PR never holds two caches. */
function homeOf($: EngineInterface, watch: Watch, read: Read): Tracked {
  const t = watch.branch;
  const isKept = t.snapshot !== undefined && t.origin !== "branch";
  if (read.kind === "none") {
    return isKept ? detach(watch) : t;
  }
  const key = keyOf(read.snapshot.url);
  if (key === t.key) {
    return t;
  }
  const adopted = watch.others.get(key);
  if (isKept) {
    detach(watch);
  }
  if (adopted === undefined) {
    return watch.branch;
  }
  if (!isKept && t.snapshot !== undefined) {
    emit($, "pr.untracked", { pr: t.snapshot.pr, reason: "branch" });
  }
  watch.others.delete(key);
  adopted.isBranch = true;
  // Its own poll in flight read by URL, which this read supersedes.
  adopted.polls += 1;
  watch.branch = adopted;
  return adopted;
}

// An ended PR away from the branch leaves the footer a poll after its last send.
function retire($: EngineInterface, watch: Watch, t: Tracked): void {
  const s = t.snapshot;
  if (t.isBranch || s === undefined || t.key === undefined || s.state === "OPEN") {
    return;
  }
  t.endedPolls += 1;
  if (t.endedPolls < 2 || t.undelivered !== undefined || t.sending > 0) {
    return;
  }
  watch.others.delete(t.key);
  watch.ended.push({ key: t.key, url: s.url, pr: s.pr, state: s.state });
  emit($, "pr.untracked", { pr: s.pr, key: t.key, reason: "ended" });
  persist($, watch);
  render($, watch);
}

async function poll($: EngineInterface, watch: Watch, t: Tracked, generation: number, now: number) {
  const seq = ++t.polls;
  const isFresh = () =>
    !watch.isStopped && watch.generation === generation && seq === t.polls && isLive(watch, t);
  try {
    const read = await readPr($, watch, t, now);
    if (read.kind === "pr") {
      const ms = (await $.clock.now()) - now;
      const detail = { pr: read.snapshot.pr, read: read.read, changed: read.changed };
      void $.modEvents.emit({ mod: MOD, event: "poll", ms, detail });
    }
    // A session.end that landed while gh ran has already cleared the status.
    if (!isFresh()) {
      return;
    }
    const home = t.isBranch ? homeOf($, watch, read) : t;
    const isCurrent = () =>
      !watch.isStopped && watch.generation === generation && isLive(watch, home);
    home.error = undefined;
    home.errors = 0;
    if (read.kind === "pr") {
      Object.assign(home, read.cache);
      if (read.read !== "hit") {
        Object.assign(home, { fullAt: now, isFullDue: false });
      }
    }
    const { isTracked, isChanged } = apply($, watch, home, read, isCurrent);
    let streak = isChanged ? 0 : home.streak + 1;
    if (isTracked && home.snapshot !== undefined) {
      streak = await streakOf($, home.snapshot);
      home.streak = streak;
    }
    home.polledAt = now;
    schedule($, home, streak, "change");
    if (home !== t && !isLive(watch, t)) {
      persist($, watch);
    }
    retire($, watch, home);
    // The pane shows the poll times, which move on every poll.
    $.ui.invalidate("ui.render");
  } catch (error) {
    if (!isFresh()) {
      return;
    }
    const message = error instanceof Error ? error.message : String(error);
    if (message !== t.error) {
      emit($, "poll.error", { pr: t.snapshot?.pr, error: message }, false);
    }
    t.error = message;
    t.errors += 1;
    t.polledAt = now;
    t.due = now + Math.min(POLL_MS.error * 2 ** (t.errors - 1), BACKOFF_CAP_MS);
    render($, watch);
  }
}

// pollingSince marks the poll in flight, for the stuck check and the pane.
async function pollNow(
  $: EngineInterface,
  watch: Watch,
  t: Tracked,
  generation: number,
  now: number,
) {
  t.pollingSince = now;
  $.ui.invalidate("ui.render");
  await poll($, watch, t, generation, now);
  if (t.pollingSince === now) {
    t.pollingSince = undefined;
  }
}

async function tick($: EngineInterface, watch: Watch, generation: number): Promise<void> {
  const now = await $.clock.now();
  if (watch.isStopped || watch.generation !== generation) {
    return;
  }
  const gapMs = now - (watch.tickedAt ?? now);
  watch.tickedAt = now;
  if (gapMs > LATE_MS) {
    const { due, polledAt } = watch.branch;
    emit($, "poll.late", { gapMs, delayMs: due - polledAt, lateMs: Math.max(0, now - due) });
  }
  let inFlight = 0;
  const ready = entriesOf(watch).filter((t) => {
    if (t.pollingSince !== undefined) {
      if (now - t.pollingSince < STUCK_MS) {
        inFlight += 1;
        return false;
      }
      emit($, "poll.stuck", { pr: t.snapshot?.pr, ms: now - t.pollingSince }, false);
    }
    return now >= t.due - TICK_MS / 2;
  });
  const picked = ready.toSorted((a, b) => a.due - b.due).slice(0, Math.max(0, PARALLEL - inFlight));
  await Promise.all(picked.map((t) => pollNow($, watch, t, generation, now)));
}

// A refresh skips the probe, so it reads everything GitHub has now.
async function refresh($: EngineInterface, watch: Watch): Promise<void> {
  if (watch.isStopped) {
    return;
  }
  const now = await $.clock.now();
  const idle = entriesOf(watch).filter((t) => t.pollingSince === undefined);
  if (idle.length === 0) {
    return;
  }
  emit($, "pane.refresh", { prs: idle.flatMap((t) => (t.snapshot ? [t.snapshot.pr] : [])) });
  for (const t of idle) {
    t.isFullDue = true;
  }
  await Promise.all(idle.map((t) => pollNow($, watch, t, watch.generation, now)));
  $.ui.invalidate("ui.render");
}

// The PR the pane draws in full.
function detailedOf(watch: Watch): Snapshot | undefined {
  const seen = seenOf(watch);
  return seen.prs[detailedIndexOf(seen)]?.snapshot;
}

function disarm(watch: Watch): void {
  watch.armed?.timer.cancel();
  watch.armed = undefined;
}

// The first press arms the merge, and a second within ARM_MS runs it.
function pressMerge($: EngineInterface, watch: Watch): void {
  const s = detailedOf(watch);
  if (s === undefined || watch.acting !== undefined || mergeModeOf(s) === undefined) {
    return;
  }
  if (watch.armed?.url === s.url) {
    disarm(watch);
    void act($, watch, s, "merge");
    return;
  }
  disarm(watch);
  const timer = $.clock.after(ARM_MS, () => {
    if (watch.armed?.timer !== timer) {
      return;
    }
    watch.armed = undefined;
    $.ui.invalidate("ui.render");
  });
  watch.armed = { url: s.url, timer };
  watch.notice = undefined;
  emit($, "pane.arm", { pr: s.pr, mode: mergeModeOf(s) });
  $.ui.invalidate("ui.render");
}

async function act($: EngineInterface, watch: Watch, s: Snapshot, action: Action): Promise<void> {
  watch.acting = { url: s.url, action };
  watch.notice = undefined;
  $.ui.invalidate("ui.render");
  const started = await $.clock.now();
  const mode = mergeModeOf(s);
  try {
    const cwd = await $.session.cwd();
    const part =
      action === "merge" && mode !== undefined
        ? await merge($, s, mode, cwd)
        : await rerunFailed($, s, cwd);
    watch.notice = { url: s.url, part };
    emit($, `pane.${action}`, { pr: s.pr, mode, ms: (await $.clock.now()) - started });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    watch.notice = { url: s.url, part: { text: `${OCT.alert} ${message}`, tone: "error" } };
    emit($, `pane.${action}`, { pr: s.pr, mode, error: message }, false);
  } finally {
    watch.acting = undefined;
    $.ui.invalidate("ui.render");
  }
  await refresh($, watch);
}

function start($: EngineInterface, watch: Watch): void {
  const generation = watch.generation;
  watch.ticker?.cancel();
  // A restarted ticker's first tick is not late, however long the old one was silent.
  watch.tickedAt = undefined;
  watch.ticker = $.clock.every(TICK_MS, () => void tick($, watch, generation));
  void tick($, watch, generation);
}

// A turn ends a backoff, so the next poll comes the unbacked wait after the
// last one, which sees a push the turn just made.
function unback($: EngineInterface, t: Tracked): void {
  if (t.error === undefined && t.streak > 0) {
    schedule($, t, 0, "turn");
  }
  // A failing watch retries at the first error wait, not its stretched one.
  else if (t.error !== undefined) {
    t.due = Math.min(t.due, t.polledAt + POLL_MS.error);
  }
}

// A turn proves the session is awake, so a ticker silent past a few periods has
// died and is started again.
async function wake($: EngineInterface, watch: Watch): Promise<void> {
  const now = await $.clock.now();
  if (watch.isStopped) {
    return;
  }
  const silentMs = now - (watch.tickedAt ?? now);
  for (const t of entriesOf(watch)) {
    unback($, t);
  }
  if (silentMs > LATE_MS) {
    emit($, "watch.revived", { silentMs, pr: watch.branch.snapshot?.pr });
    start($, watch);
  }
}

/** Adds a PR to the watch, or raises its reason to stay; the reply says which. */
function track(
  $: EngineInterface,
  watch: Watch,
  ref: PrRef,
  origin: Exclude<Origin, "branch">,
): string {
  const name = `${ref.owner}/${ref.repo}#${ref.pr}`;
  const existing = entriesOf(watch).find((t) => t.key === ref.key);
  if (existing !== undefined) {
    if (existing.origin !== "branch") {
      return `Already tracking ${name}`;
    }
    existing.origin = origin;
    persist($, watch);
    return `Tracking ${name}, which stays after the branch moves`;
  }
  const t = trackedOf(origin, false, ref);
  watch.others.set(ref.key, t);
  emit($, "pr.tracking", { key: ref.key, origin });
  if (!watch.isStopped) {
    void pollFirst($, watch, t);
  }
  return `Tracking ${name}`;
}

async function pollFirst($: EngineInterface, watch: Watch, t: Tracked): Promise<void> {
  const generation = watch.generation;
  const now = await $.clock.now();
  if (watch.isStopped || watch.generation !== generation) {
    return;
  }
  await pollNow($, watch, t, generation, now);
}

function untrack(
  $: EngineInterface,
  watch: Watch,
  match: (t: Tracked) => boolean,
  label: string,
): string {
  const found = entriesOf(watch).filter((t) => t.key !== undefined && match(t));
  if (found.length === 0) {
    return `Not tracking ${label}`;
  }
  if (found.length > 1) {
    return `${label} matches several PRs; pass its URL`;
  }
  const [t] = found;
  if (t?.key === undefined) {
    return `Not tracking ${label}`;
  }
  if (t.isBranch) {
    t.origin = "branch";
    persist($, watch);
    return `${label} is this branch's PR, so it stays while the branch is checked out`;
  }
  watch.others.delete(t.key);
  emit($, "pr.untracked", { pr: t.snapshot?.pr, key: t.key, reason: "command" });
  persist($, watch);
  render($, watch);
  return `Stopped tracking ${label}`;
}

async function restore($: EngineInterface, watch: Watch): Promise<void> {
  const { value = [] } = await $.state.get({ plugin: "github", key: "tracked" });
  for (const { url, origin } of value) {
    const ref = parsePrUrl(url);
    if (ref !== undefined && !entriesOf(watch).some((t) => t.key === ref.key)) {
      watch.others.set(ref.key, trackedOf(origin, false, ref));
    }
  }
}

function isTargetOf(watch: Watch, t: Tracked, target: Target): boolean {
  const url = t.snapshot?.url;
  if (url === undefined) {
    return false;
  }
  if (target.kind === "branch") {
    return t === watch.branch;
  }
  if (target.kind === "url") {
    return t.key === target.ref.key;
  }
  if (target.kind === "other") {
    return false;
  }
  return t.snapshot?.pr === target.pr && (target.repo === undefined || isRepoOf(url, target.repo));
}

async function hasGh($: EngineInterface): Promise<boolean> {
  try {
    return (await $.process.run(["gh", "--version"], { timeoutMs: 5000 })).exitCode === 0;
  } catch {
    // run() rejects when gh is not on PATH.
    return false;
  }
}

/**
 * Watches the current branch's pull request, and every other PR this session
 * opens or names with `/pr track`, with `gh`, and shows their CI and review
 * state at the end of the prompt footer. What `decide` promotes is sent to the
 * model, along with a block already present when a PR is first seen. Every
 * other change is only shown and logged.
 */
export function register(on: On, options: PluginOptions): void {
  const { noise, error: noiseError } = noiseOf(
    String(options.reviewers ?? ""),
    String(options.ignore ?? ""),
    String(options.ignoreBody ?? ""),
  );
  const watch: Watch = {
    branch: trackedOf("branch", true),
    others: new Map(),
    ended: [],
    me: new Map(),
    noise,
    ticker: undefined,
    tickedAt: undefined,
    turns: new Map(),
    footer: undefined,
    isMutedOpen: false,
    selected: undefined,
    armed: undefined,
    acting: undefined,
    notice: undefined,
    generation: 0,
    isStopped: true,
  };

  on("session.start", async ($, e, next) => {
    const generation = watch.generation;
    const started = await next(e);
    if (!e.isInteractive) {
      emit($, "session.start", { active: false, reason: "non-interactive" });
      return started;
    }
    if (options.watch === false) {
      emit($, "session.start", { active: false, reason: "watch off" });
      return started;
    }
    if (!(await hasGh($))) {
      emit($, "session.start", { active: false, reason: "gh unavailable" });
      return started;
    }
    // A session.end while this start was in flight has moved the generation on.
    if (watch.generation !== generation) {
      return started;
    }
    emit($, "session.start", { active: true });
    // The watch runs without the command, so a refusal only logs.
    $.command
      .register({
        name: "pr",
        description: "Show what the PR watcher sees, or track or untrack a PR",
        argumentHint: "[track <url> | untrack <url|#n>]",
      })
      .catch((error: unknown) => {
        emit($, "command.register", { error: String(error) }, false);
      });
    if (noiseError !== undefined) {
      emit($, "ignoreBody.invalid", { error: noiseError }, false);
    }
    if (watch.isStopped) {
      watch.isStopped = false;
      watch.me.clear();
      watch.generation += 1;
      watch.tickedAt = undefined;
      await restore($, watch);
      for (const t of entriesOf(watch)) {
        Object.assign(t, { due: 0, pollingSince: undefined, streak: 0 });
      }
      start($, watch);
    } else {
      void wake($, watch);
    }
    return started;
  });

  on("ui.render", { component: "PromptHint" }, async ($, e, next) => {
    const footer = watch.footer;
    if (footer === undefined) {
      return next(e);
    }
    if (e.viewport === undefined) {
      const tail = e.props.tail === undefined ? footer.tail : `${e.props.tail} · ${footer.tail}`;
      return next({ ...e, props: { ...e.props, tail } });
    }
    return drawFooter($, e, footer.chips, await next(e));
  });

  on("session.end", ($, e, next) => {
    if (!CONTINUING.has(e.reason)) {
      watch.isStopped = true;
      watch.generation += 1;
      watch.ticker?.cancel();
      watch.footer = undefined;
      $.ui.invalidate("ui.render");
    }
    return next(e);
  });

  on("command.run", { command: "pr" }, async ($, e) => {
    const command = parsePrCommand(e.args);
    if (command.kind === "invalid") {
      return { text: `/pr: ${command.reason}` };
    }
    if (command.kind === "track") {
      return { text: track($, watch, command.ref, "manual") };
    }
    if (command.kind === "untrack") {
      if ("ref" in command) {
        const { ref } = command;
        return {
          text: untrack($, watch, (t) => t.key === ref.key, `${ref.owner}/${ref.repo}#${ref.pr}`),
        };
      }
      const { pr } = command;
      return { text: untrack($, watch, (t) => t.snapshot?.pr === pr, `#${pr}`) };
    }
    // A second /pr closes it: the close mark and its chord do not reach every terminal.
    if ((await $.ui.panes()).some((pane) => pane.id === PANE)) {
      await $.ui.close({ id: PANE });
      emit($, "pane.close", {});
      return {};
    }
    const opened = await $.ui.open({ id: PANE, title: "PR", closeOnEscape: true });
    emit($, "pane.open", { placed: opened.isPlaced, pr: watch.branch.snapshot?.pr });
    return opened.isPlaced ? {} : { text: `/pr: the pane is not drawn (${opened.reason})` };
  }).catch(($, e, next) => {
    emit($, "pane.open", { error: next.error.message }, false);
    return { text: `/pr failed: ${next.error.message ?? next.error.kind}` };
  });

  on("ui.render", { component: "Pane", requestId: PANE }, async ($, e) =>
    drawPane($, e, seenOf(watch), await $.clock.now()),
  );

  on("ui.press", { plugin: "github" }, async ($, e, next) => {
    if (e.element !== MERGE) {
      disarm(watch);
    }
    if (e.element === MERGE) {
      pressMerge($, watch);
      return { element: e.element };
    }
    if (e.element === RERUN) {
      const s = detailedOf(watch);
      if (s !== undefined && watch.acting === undefined) {
        void act($, watch, s, "rerun");
      }
      return { element: e.element };
    }
    if (e.element.startsWith(SELECT)) {
      const pr = seenOf(watch).prs[Number(e.element.slice(SELECT.length))];
      if (pr !== undefined) {
        watch.selected = pr.snapshot.url;
      }
      emit($, "pane.select", { pr: pr?.snapshot.pr });
      $.ui.invalidate("ui.render");
      return { element: e.element };
    }
    if (e.element === REFRESH) {
      void refresh($, watch);
      return { element: e.element };
    }
    if (e.element !== MUTED) {
      return next(e);
    }
    watch.isMutedOpen = !watch.isMutedOpen;
    const count = detailedOf(watch)?.muted.length;
    emit($, "pane.muted", { open: watch.isMutedOpen, count });
    $.ui.invalidate("ui.render");
    return { element: e.element };
  });

  // Not tool.call: a Bash hook there turns off moving a command to the background.
  on("classic.PostToolUse", ($, e, next) => {
    const bash = bashOf(e);
    if (bash !== undefined && !watch.isStopped) {
      const found = prUrlsOf(bash.command, bash.output);
      for (const { ref, origin } of found) {
        track($, watch, ref, origin);
      }
      if (found.length > 0) {
        emit($, "discover", { origin: found[0]?.origin, count: found.length });
        persist($, watch);
      }
    }
    return next(e);
  }).catch(($, e, next) => next(e));

  // tool.check decides before the call runs, so the hook never holds a running command.
  on("tool.check", { tool: "Bash" }, ($, e, next) => {
    const command = commandOf(e.input);
    if (watch.isStopped || e.tool_use_id === undefined || command === undefined) {
      return next(e);
    }
    const wait = pollOf(command);
    if (wait === undefined) {
      return next(e);
    }
    const t = entriesOf(watch).find(
      (entry) =>
        isLive(watch, entry) &&
        entry.snapshot?.state === "OPEN" &&
        isTargetOf(watch, entry, wait.target),
    );
    const snapshot = t?.snapshot;
    // A subagent's turn ending hands back to its caller, which the watch does not wake,
    // and another author's PR withholds its failures and feedback.
    if (
      t === undefined ||
      snapshot === undefined ||
      e.agentId !== undefined ||
      !snapshot.isAuthor
    ) {
      let reason = e.agentId === undefined ? "unowned" : "subagent";
      if (t === undefined) {
        reason = wait.target.kind === "other" ? "selector" : "untracked";
      }
      emit($, "wait", { kind: wait.kind, target: wait.target.kind, verdict: "pass", reason });
      return next(e);
    }
    t.isAwaited = true;
    emit($, "wait", {
      kind: wait.kind,
      target: wait.target.kind,
      verdict: "deny",
      pr: snapshot.pr,
      phase: snapshot.phase,
    });
    return { decision: "deny", reason: pollReasonOf(snapshot, isNamedOf(watch, t)) };
  }).catch(($, e, next) => {
    emit($, "wait", { error: next.error.message ?? next.error.kind }, false);
    return next(e);
  });

  on("turn.start", async ($, e, next) => {
    // Every span is kept: a full read rescans every post, old ones included.
    watch.turns.set(e.turnId, [await $.clock.now(), undefined]);
    render($, watch);
    return next(e);
  }).catch(($, e, next) => next(e));

  on("turn.complete", async ($, e, next) => {
    const span = watch.turns.get(e.turnId);
    if (span !== undefined) {
      span[1] = await $.clock.now();
    }
    render($, watch);
    if (e.agentId === undefined) {
      // No probed resource moves when a thread is resolved, which a turn often does.
      for (const t of entriesOf(watch)) {
        t.isFullDue = true;
      }
      void wake($, watch);
    }
    return next(e);
  }).catch(($, e, next) => next(e));
}
