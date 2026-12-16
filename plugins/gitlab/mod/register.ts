import type { EngineInterface, On, PluginOptions } from "claude-code";
import {
  BACKOFF_CAP_MS,
  LATE_MS,
  POLL_MS,
  POLL_WIDTH,
  STUCK_MS,
  TICK_MS,
  mute,
  schedule,
  streakOf,
} from "./cadence.ts";
import { awaitedOf, baselineOf, combine, decide, ownedOf } from "./decide.ts";
import type { Promoted } from "./decide.ts";
import { namedOf, send, stillDue } from "./delivery.ts";
import { bashOf, mrUrlsOf, parseMrCommand, parseMrUrl } from "./discover.ts";
import type { MrRef } from "./discover.ts";
import { budgetOf, chipsOf, drawFooter, fit } from "./footer.tsx";
import { pollReasonOf } from "./message.ts";
import { MUTED, PANE, REFRESH, drawPane, focusOf } from "./pane.tsx";
import { commandOf, isProjectOf, pollOf } from "./poll.ts";
import type { Target } from "./poll.ts";
import { readMr } from "./reading.ts";
import { isOpen, noiseOf, turnOf } from "./snapshot.ts";
import type { Snapshot } from "./snapshot.ts";
import { statusOf } from "./status.ts";
import {
  allOf,
  emit,
  entriesOf,
  isBusy,
  keyOf,
  persist,
  render,
  restore,
  trackedOf,
  viewOf,
} from "./tracking.ts";
import type { Origin, Polled, Tracked, Watch } from "./tracking.ts";

// /clear and /resume keep the process running, so the watch continues.
const CONTINUING = new Set(["clear", "resume"]);

// The slot hands an MR the session created, pushed, or named on to the others
// when the branch moves off it, and takes over an MR already tracked when the
// branch moves onto it, so one MR never holds two caches.
function rehome($: EngineInterface, watch: Watch, read: Polled): void {
  const slot = watch.slot;
  const prev = slot.snapshot;
  const was = prev === undefined ? undefined : keyOf(prev);
  const is = read.kind === "mr" ? keyOf(read.snapshot) : undefined;
  if (was === is) {
    return;
  }
  const { polls, pollingSince, branch, none } = slot;
  if (prev !== undefined && was !== undefined) {
    const ref = parseMrUrl(prev.url);
    if (slot.origin !== "branch" && ref !== undefined) {
      const origin = slot.origin === "manual" ? "manual" : "pushed";
      watch.others.set(was, { ...slot, ref, origin, isBranch: false, pollingSince: undefined });
      Object.assign(slot, trackedOf(undefined, "branch"), { polls, pollingSince, branch, none });
    } else {
      emit($, "mr.untracked", { mr: prev.mr, reason: "branch" });
    }
  }
  const entry = is === undefined ? undefined : watch.others.get(is);
  if (is === undefined || entry === undefined) {
    return;
  }
  watch.others.delete(is);
  // An in-flight poll of the entry is now stale.
  entry.polls += 1;
  Object.assign(slot, {
    ...entry,
    ref: undefined,
    isBranch: true,
    polls,
    pollingSince,
    branch,
    none,
  });
}

interface Applied {
  isTracked: boolean;
  isChanged: boolean;
}

function apply(
  $: EngineInterface,
  watch: Watch,
  t: Tracked,
  read: Polled,
  isCurrent: () => boolean,
): Applied {
  if (read.kind === "none") {
    const prev = t.snapshot;
    const none = `${read.reason} ${read.branch}`;
    const isChanged = prev !== undefined || none !== t.none;
    if (isChanged) {
      emit($, "mr.none", { reason: read.reason, branch: read.branch, from: prev?.mr });
    }
    t.none = none;
    t.snapshot = undefined;
    t.held = [];
    t.branch = read.branch;
    t.undelivered = undefined;
    render($, watch);
    return { isTracked: false, isChanged };
  }
  t.none = undefined;
  const prev = t.snapshot;
  const isSameMr =
    prev !== undefined &&
    prev.mr === read.snapshot.mr &&
    prev.projectId === read.snapshot.projectId;
  // An undecided poll keeps the last answer, so a recompute does not re-announce a block.
  const decided = read.snapshot.block;
  const next =
    isSameMr && decided === undefined ? { ...read.snapshot, block: prev.block } : read.snapshot;
  let due: Promoted[];
  let attempt = 1;
  let isChanged = true;
  if (!isSameMr) {
    const { mr, head, phase, state } = next;
    emit($, "mr.tracked", { mr, head, phase, state, origin: t.origin });
    t.undelivered = undefined;
    t.held = [];
    t.isAwaited = false;
    mute($, t, undefined, next);
    due = baselineOf(next);
    for (const { action, ...detail } of due) {
      emit($, action, { mr: next.mr, head: next.head, baseline: true, ...detail });
    }
  } else {
    mute($, t, prev, next);
    const raw = decide(prev, next);
    const decisions = t.isAwaited ? awaitedOf(raw) : raw;
    for (const { action, ...detail } of decisions) {
      emit($, action, { mr: next.mr, head: next.head, ...detail });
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
  if (!isSameMr || JSON.stringify(turn) !== JSON.stringify(turnOf(prev))) {
    emit($, "review.turn", { mr: next.mr, head: next.head, ...turn });
  }
  t.snapshot = next;
  if (t.isBranch) {
    t.branch = read.branch;
  }
  render($, watch);
  if (!isOpen(next) || due.some((d) => d.kind === "ci.passed" || d.kind === "ci.failed")) {
    t.isAwaited = false;
  }
  const { sent, withheld } = ownedOf(next, due);
  for (const { action, ...detail } of withheld) {
    emit($, "withheld", { mr: next.mr, head: next.head, ...detail });
  }
  // The send resolves when the prompt reaches the model, so the next poll is not held on it.
  if (sent.length > 0) {
    void send($, watch, t, next, sent, t.held, attempt, isCurrent);
    t.held = [];
  }
  return { isTracked: !isSameMr, isChanged };
}

// An MR off the branch that ended leaves after the poll following the one that
// announced it, once nothing about it waits to be delivered.
function retire($: EngineInterface, watch: Watch, t: Tracked, prev: Snapshot | undefined) {
  const next = t.snapshot;
  if (t.isBranch || next === undefined || prev === undefined) {
    return;
  }
  if (isOpen(prev) || isOpen(next) || t.undelivered !== undefined) {
    return;
  }
  watch.others.delete(keyOf(next));
  watch.ended.push(next);
  emit($, "mr.untracked", { mr: next.mr, reason: "ended", state: next.state });
  void persist($, watch);
  render($, watch);
}

async function poll($: EngineInterface, watch: Watch, t: Tracked, generation: number, now: number) {
  const isCurrent = () => !watch.isStopped && watch.generation === generation;
  const seq = ++t.polls;
  try {
    const read = await readMr($, watch, t, now);
    if (read.kind === "mr") {
      const detail = { mr: read.snapshot.mr, read: read.read };
      emit($, "poll", detail, true, (await $.clock.now()) - now);
    }
    // A session.end that landed while glab ran has already cleared the status.
    if (!isCurrent() || seq !== t.polls) {
      return;
    }
    if (t.isBranch) {
      rehome($, watch, read);
    }
    const prev = t.snapshot;
    t.error = undefined;
    t.errors = 0;
    if (read.kind === "mr" && read.feedback !== undefined) {
      if (read.read !== "hit") {
        Object.assign(t, { fullAt: now, isFullDue: false });
      }
      t.feedback = read.feedback;
    }
    const { isTracked, isChanged } = apply($, watch, t, read, isCurrent);
    let streak = isChanged ? 0 : t.streak + 1;
    if (isTracked && t.snapshot !== undefined) {
      streak = await streakOf($, t.snapshot);
      t.streak = streak;
    }
    t.polledAt = now;
    schedule($, t, streak, "change");
    retire($, watch, t, prev);
    // The pane shows the poll times, which move on every poll.
    $.ui.invalidate("ui.render");
  } catch (error) {
    if (!isCurrent() || seq !== t.polls) {
      return;
    }
    const message = error instanceof Error ? error.message : String(error);
    if (message !== t.error) {
      emit($, "poll.error", { error: message }, false);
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

async function pollEach(
  $: EngineInterface,
  watch: Watch,
  due: Tracked[],
  generation: number,
  now: number,
) {
  for (let i = 0; i < due.length; i += POLL_WIDTH) {
    const batch = due.slice(i, i + POLL_WIDTH);
    // Each batch waits on the last, which bounds the glab calls in flight.
    // oxlint-disable-next-line no-await-in-loop
    await Promise.all(batch.map((t) => pollNow($, watch, t, generation, now)));
  }
}

// A checkout switching branches would otherwise show the old MR until the next poll is due.
async function isBranchMoved($: EngineInterface, t: Tracked): Promise<boolean> {
  if (t.branch === undefined || t.error !== undefined) {
    return false;
  }
  const cwd = await $.session.cwd();
  const head = await $.process.run(["git", "rev-parse", "--abbrev-ref", "HEAD"], { cwd });
  return head.exitCode === 0 && head.stdout.trim() !== t.branch;
}

async function isDue($: EngineInterface, t: Tracked, now: number): Promise<boolean> {
  if (t.pollingSince !== undefined) {
    if (now - t.pollingSince < STUCK_MS) {
      return false;
    }
    emit($, "poll.stuck", { ms: now - t.pollingSince }, false);
  }
  if (now >= t.due - TICK_MS / 2) {
    return true;
  }
  return t.isBranch && (await isBranchMoved($, t));
}

async function tick($: EngineInterface, watch: Watch, generation: number): Promise<void> {
  const now = await $.clock.now();
  if (watch.isStopped || watch.generation !== generation) {
    return;
  }
  const gapMs = now - (watch.tickedAt ?? now);
  watch.tickedAt = now;
  if (gapMs > LATE_MS) {
    const { due, polledAt } = watch.slot;
    emit($, "poll.late", { gapMs, delayMs: due - polledAt, lateMs: Math.max(0, now - due) });
  }
  const all = allOf(watch);
  const isEach = await Promise.all(all.map((t) => isDue($, t, now)));
  await pollEach(
    $,
    watch,
    all.filter((_, i) => isEach[i]),
    generation,
    now,
  );
}

// A refresh skips the cached reads, so it reads everything GitLab has now.
async function refresh($: EngineInterface, watch: Watch): Promise<void> {
  if (watch.isStopped) {
    return;
  }
  const idle = allOf(watch).filter((t) => t.pollingSince === undefined);
  if (idle.length === 0) {
    return;
  }
  const now = await $.clock.now();
  emit($, "pane.refresh", { mr: watch.slot.snapshot?.mr, count: idle.length });
  for (const t of idle) {
    t.isFullDue = true;
  }
  await pollEach($, watch, idle, watch.generation, now);
  $.ui.invalidate("ui.render");
}

function start($: EngineInterface, watch: Watch): void {
  const generation = watch.generation;
  watch.ticker?.cancel();
  // A restarted ticker's first tick is not late, however long the old one was silent.
  watch.tickedAt = undefined;
  watch.ticker = $.clock.every(TICK_MS, () => void tick($, watch, generation));
  void tick($, watch, generation);
}

// A turn ends a backoff, so the next poll comes the unbacked wait after the last
// one, which sees a push the turn just made. A failing MR retries at the first
// error wait, not its stretched one.
function rewind($: EngineInterface, t: Tracked): void {
  if (t.error === undefined && t.streak > 0) {
    schedule($, t, 0, "turn");
  } else if (t.error !== undefined) {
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
  for (const t of allOf(watch)) {
    rewind($, t);
  }
  if (silentMs > LATE_MS) {
    emit($, "watch.revived", { silentMs, mr: watch.slot.snapshot?.mr });
    start($, watch);
  }
}

/** Starts tracking each MR not yet tracked, and returns how many were new. */
function track(watch: Watch, refs: MrRef[], origin: Exclude<Origin, "branch">): number {
  let added = 0;
  for (const ref of refs) {
    const slot = watch.slot;
    if (slot.snapshot !== undefined && keyOf(slot.snapshot) === ref.key) {
      if (slot.origin === "branch") {
        slot.origin = origin;
      }
      continue;
    }
    if (watch.others.has(ref.key)) {
      continue;
    }
    watch.others.set(ref.key, trackedOf(ref, origin));
    added += 1;
  }
  return added;
}

function untrack(watch: Watch, key: string | number): Snapshot | MrRef | undefined {
  const matches = (url: string | undefined, iid: number | undefined) =>
    typeof key === "number" ? iid === key : url !== undefined && parseMrUrl(url)?.key === key;
  const slot = watch.slot;
  if (slot.origin !== "branch" && matches(slot.snapshot?.url, slot.snapshot?.mr)) {
    slot.origin = "branch";
    return slot.snapshot;
  }
  for (const [k, t] of watch.others) {
    if (matches(t.ref?.url, t.ref?.iid)) {
      watch.others.delete(k);
      return t.snapshot ?? t.ref;
    }
  }
  return undefined;
}

async function discover($: EngineInterface, watch: Watch, event: unknown): Promise<void> {
  const bash = bashOf(event);
  if (bash === undefined || watch.isStopped) {
    return;
  }
  const found = mrUrlsOf(bash.command, bash.output);
  if (found.length === 0) {
    return;
  }
  const origin = /\bglab\s+mr\s+(create|new)\b/.test(bash.command) ? "created" : "pushed";
  const count = track(watch, found, origin);
  emit($, "discover", { origin, count, found: found.length });
  await persist($, watch);
  if (count > 0) {
    void tick($, watch, watch.generation);
  }
}

async function mrCommand($: EngineInterface, watch: Watch, args: string) {
  const command = parseMrCommand(args);
  if (command.kind === "invalid") {
    return { text: `/mr: ${command.reason}` };
  }
  if (command.kind === "track") {
    if (track(watch, [command.ref], "manual") === 0) {
      return { text: `/mr: already tracking ${command.ref.url}` };
    }
    emit($, "discover", { origin: "manual", count: 1, found: 1 });
    await persist($, watch);
    void tick($, watch, watch.generation);
    return { text: `/mr: tracking ${command.ref.url}` };
  }
  if (command.kind === "untrack") {
    const removed = untrack(watch, "ref" in command ? command.ref.key : command.iid);
    if (removed === undefined) {
      return { text: `/mr: not tracking ${args.trim().slice(8)}` };
    }
    const iid = "mr" in removed ? removed.mr : removed.iid;
    emit($, "mr.untracked", { mr: iid, reason: "command" });
    await persist($, watch);
    render($, watch);
    return { text: `/mr: stopped tracking ${removed.url}` };
  }
  return undefined;
}

function isTargetOf(watch: Watch, t: Tracked, target: Target): boolean {
  const snapshot = t.snapshot;
  if (snapshot === undefined) {
    return false;
  }
  if (target.kind === "branch") {
    return t === watch.slot;
  }
  if (target.kind === "url") {
    return keyOf(snapshot) === target.ref.key;
  }
  if (target.kind === "pipeline") {
    return snapshot.pipeline === target.id;
  }
  if (target.kind === "ref") {
    return t.isBranch && t.branch === target.ref;
  }
  if (target.kind === "sha") {
    return target.sha.length >= 7 && snapshot.head.startsWith(target.sha);
  }
  if (target.kind === "other") {
    return false;
  }
  return (
    snapshot.mr === target.iid &&
    (target.project === undefined || isProjectOf(snapshot.url, snapshot.projectId, target.project))
  );
}

async function hasGlab($: EngineInterface): Promise<boolean> {
  try {
    return (await $.process.run(["glab", "--version"], { timeoutMs: 5000 })).exitCode === 0;
  } catch {
    // run() rejects when glab is not on PATH.
    return false;
  }
}

/**
 * Watches the current branch's merge request with `glab`, plus each MR the
 * session creates, pushes, or names with `/mr track`, and shows their pipeline
 * and approval state at the end of the prompt footer. What `decide` promotes is
 * sent to the model, along with a block already present when an MR is first
 * seen. Every other change is only shown and logged.
 */
export function register(on: On, options: PluginOptions): void {
  const { noise, error: noiseError } = noiseOf(
    String(options.reviewers ?? ""),
    String(options.ignore ?? ""),
    String(options.ignoreBody ?? ""),
  );
  const watch: Watch = {
    slot: trackedOf(undefined, "branch"),
    others: new Map(),
    ended: [],
    me: new Map(),
    members: new Map(),
    noise,
    ticker: undefined,
    tickedAt: undefined,
    turns: new Map(),
    isMutedOpen: false,
    line: undefined,
    fits: undefined,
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
    if (!(await hasGlab($))) {
      emit($, "session.start", { active: false, reason: "glab unavailable" });
      return started;
    }
    // A session.end while this start was in flight has moved the generation on.
    if (watch.generation !== generation) {
      return started;
    }
    emit($, "session.start", { active: true });
    // The watch runs without the command, so a refusal only logs.
    $.command
      .register({ name: "mr", description: "Show what the MR watcher sees, or track another MR" })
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
      for (const t of allOf(watch)) {
        Object.assign(t, { due: 0, pollingSince: undefined, streak: 0 });
      }
      await restore($, watch);
      start($, watch);
    } else {
      void wake($, watch);
    }
    return started;
  });

  on("ui.render", { component: "PromptHint" }, async ($, e, next) => {
    const entries = entriesOf(watch);
    if (watch.line === undefined || entries.length === 0) {
      return next(e);
    }
    const tail = e.props.tail === undefined ? watch.line : `${e.props.tail} · ${watch.line}`;
    if (e.viewport === undefined) {
      return next({ ...e, props: { ...e.props, tail } });
    }
    const { columns } = e.viewport;
    const budget = budgetOf(columns, e.props.hint);
    const fitted = fit(chipsOf(entries, isBusy(watch), e.props.hint), budget);
    const tiers = fitted.kind === "count" ? "count" : fitted.placed.map((p) => p.tier).join(",");
    const detail = { columns, budget, tiers, rest: 0 };
    if (fitted.kind === "chips") {
      detail.rest = fitted.rest?.count ?? 0;
    }
    const fits = JSON.stringify(detail);
    if (fits !== watch.fits) {
      watch.fits = fits;
      emit($, "footer.fit", detail);
    }
    // Too narrow for the MRs: the engine cuts its own tail at the row's end, where a drawn row would wrap.
    if (fitted.kind === "count") {
      return next({ ...e, props: { ...e.props, tail } });
    }
    return drawFooter($, e, await next(e), fitted);
  });

  on("session.end", ($, e, next) => {
    if (!CONTINUING.has(e.reason)) {
      watch.isStopped = true;
      watch.generation += 1;
      watch.ticker?.cancel();
      watch.line = undefined;
      $.ui.invalidate("ui.render");
    }
    return next(e);
  });

  on("classic.PostToolUse", async ($, e, next) => {
    const result = await next(e);
    await discover($, watch, e);
    return result;
  }).catch(($, e, next) => next(e));

  on("command.run", { command: "mr" }, async ($, e) => {
    const answer = await mrCommand($, watch, e.args);
    if (answer !== undefined) {
      return answer;
    }
    // A second /mr closes it: the close mark and its chord do not reach every terminal.
    if ((await $.ui.panes()).some((pane) => pane.id === PANE)) {
      await $.ui.close({ id: PANE });
      emit($, "pane.close", {});
      return {};
    }
    const opened = await $.ui.open({ id: PANE, title: "MR", closeOnEscape: true });
    emit($, "pane.open", { placed: opened.isPlaced, mr: watch.slot.snapshot?.mr });
    return opened.isPlaced ? {} : { text: `/mr: the pane is not drawn (${opened.reason})` };
  }).catch(($, e, next) => {
    emit($, "pane.open", { error: next.error.message }, false);
    return { text: `/mr failed: ${next.error.message ?? next.error.kind}` };
  });

  on("ui.render", { component: "Pane", requestId: PANE }, async ($, e) => {
    return drawPane($, e, viewOf(watch), await $.clock.now());
  });

  on("ui.press", { plugin: "gitlab" }, ($, e, next) => {
    if (e.element === REFRESH) {
      void refresh($, watch);
      return { element: e.element };
    }
    if (e.element !== MUTED) {
      return next(e);
    }
    watch.isMutedOpen = !watch.isMutedOpen;
    const focus = focusOf(viewOf(watch).mrs, isBusy(watch));
    emit($, "pane.muted", { open: watch.isMutedOpen, count: focus?.snapshot?.muted.length });
    $.ui.invalidate("ui.render");
    return { element: e.element };
  });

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
    const t = allOf(watch).find(
      (entry) =>
        entry.snapshot !== undefined &&
        isOpen(entry.snapshot) &&
        isTargetOf(watch, entry, wait.target),
    );
    const snapshot = t?.snapshot;
    // A subagent's turn ending hands back to its caller, which the watch does not wake,
    // and another author's MR withholds its failures and feedback.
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
      mr: snapshot.mr,
      phase: snapshot.phase,
    });
    return { decision: "deny", reason: pollReasonOf(snapshot, namedOf(watch, t, snapshot)) };
  }).catch(($, e, next) => {
    emit($, "wait", { error: next.error.message ?? next.error.kind }, false);
    return next(e);
  });

  on("turn.start", async ($, e, next) => {
    // Every span is kept: a full read rescans every note, old ones included.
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
      // Resolving a thread leaves updated_at alone, and a turn often resolves one.
      for (const t of allOf(watch)) {
        t.isFullDue = true;
      }
      void wake($, watch);
    }
    return next(e);
  }).catch(($, e, next) => next(e));
}
