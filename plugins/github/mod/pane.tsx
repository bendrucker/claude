import type { EngineInterface, RenderElement, RenderInput } from "claude-code";
import { canRerun, mergeLabel, mergeModeOf } from "./actions.ts";
import type { Action } from "./actions.ts";
import { turnOf } from "./decide.ts";
import { nameOf } from "./message.ts";
import type { Snapshot } from "./snapshot.ts";
import { OCT, SEP, statusPartsOf } from "./status.ts";
import type { Part } from "./status.ts";

export const PANE = "pr";
export const MUTED = "muted";
export const REFRESH = "refresh";
export const MERGE = "merge";
export const RERUN = "rerun";
/** Prefixes a PR's position in the pane, from 0, to name its select button. */
export const SELECT = "select-";

/** One tracked PR as the pane shows it. */
export interface SeenPr {
  snapshot: Snapshot;
  error: string | undefined;
  isBranch: boolean;
}

/** What the watch holds that the pane shows. */
export interface Seen {
  /** Tracked PRs, the one that most needs the author first. */
  prs: SeenPr[];
  /** Why the branch has no PR, when it has none. */
  none: string | undefined;
  /** PRs retired after they ended. */
  ended: { url: string; name: string; state: string }[];
  polledAt: number;
  due: number;
  isMutedOpen: boolean;
  isBusy: boolean;
  isPolling: boolean;
  /** The URL of the PR drawn in full. The first PR is when it is undefined or gone. */
  selected: string | undefined;
  /** The URL of the PR whose merge button waits for a second press. */
  armed: string | undefined;
  /** The action running on a PR. */
  acting: { url: string; action: Action } | undefined;
  /** How the last action on a PR ended. */
  notice: { url: string; part: Part } | undefined;
}

/** The position of the PR the pane draws in full. */
export function detailedIndexOf(seen: Pick<Seen, "prs" | "selected">): number {
  const index = seen.prs.findIndex((pr) => pr.snapshot.url === seen.selected);
  return Math.max(0, index);
}

// Section labels sit in a column this wide, so their contents line up.
const LABEL = 8;

// Below this many body columns, section labels turn to icons and secondary details drop.
const NARROW = 44;

const ICONS: Record<string, string> = {
  Checks: OCT.checklist,
  Review: OCT.codeReview,
  Merge: OCT.gitPullRequest,
  Muted: OCT.bellSlash,
};

const DOING: Record<Action, string> = { merge: "merging", rerun: "re-running" };

const MARK = {
  failed: { text: OCT.xCircle, tone: "error" },
  pending: { text: OCT.dotFill, tone: "warning" },
  passed: { text: OCT.checkCircle, tone: "success" },
} as const satisfies Record<string, Part>;

const ORDER = { failed: 0, pending: 1, passed: 2 } as const;

const DECISIONS: Record<string, Part> = {
  APPROVED: { text: `${OCT.check} approved`, tone: "success" },
  CHANGES_REQUESTED: { text: `${OCT.reply} changes requested`, tone: "error" },
  REVIEW_REQUIRED: { text: `${OCT.eye} review required`, tone: "warning" },
};

function ago(ms: number): string {
  const minutes = Math.floor(Math.abs(ms) / 60_000);
  if (minutes < 1) {
    return "";
  }
  return minutes < 60 ? `${minutes}m` : `${Math.round(minutes / 6) / 10}h`;
}

const kept = (parts: (Part | undefined)[]): Part[] => parts.filter((part) => part !== undefined);

const since = (ms: number) => (ms < 60_000 ? "just now" : `${ago(ms)} ago`);

const people = (names: string[]) => names.map((name) => `@${name}`).join(", ");

function checkParts(s: Snapshot): Part[] {
  const passed = s.total - s.pending - s.failed.length;
  if (s.total === 0) {
    return [{ text: "none reported", tone: "subtle" }];
  }
  if (passed === s.total) {
    return [{ text: `${OCT.checkCircle} all ${s.total} passed`, tone: "success" }];
  }
  return kept([
    s.failed.length > 0
      ? { text: `${OCT.xCircle} ${s.failed.length} failed`, tone: "error" }
      : undefined,
    s.pending > 0 ? { text: `${OCT.dotFill} ${s.pending} running`, tone: "warning" } : undefined,
    passed > 0 ? { text: `${OCT.checkCircle} ${passed} passed`, tone: "subtle" } : undefined,
  ]);
}

function reviewParts(s: Snapshot): Part[] {
  const { turn, waiting } = turnOf(s);
  return kept([
    DECISIONS[s.reviewDecision] ?? { text: "not required", tone: "subtle" },
    turn === "author" && waiting.length > 0
      ? { text: `requested by ${people(waiting)}`, tone: "subtle" }
      : undefined,
    turn === "reviewer"
      ? { text: `${OCT.hourglass} waiting on ${people(waiting)}`, tone: "suggestion" }
      : undefined,
    s.threads > 0
      ? {
          text: `${OCT.commentDiscussion} ${s.threads} unresolved ${s.threads === 1 ? "thread" : "threads"}`,
          tone: "suggestion",
        }
      : undefined,
  ]);
}

function mergeParts(s: Snapshot): Part[] {
  const { merging } = s;
  const base = s.base === "" ? "the base" : s.base;
  const parts = kept([
    s.block === "conflict"
      ? { text: `${OCT.gitMerge}${OCT.x} conflicts with ${base}`, tone: "error" }
      : undefined,
    s.block === "behind" ? { text: `${OCT.arrowDown} behind ${base}`, tone: "warning" } : undefined,
    merging.kind === "queued"
      ? { text: `${OCT.gitMergeQueue} queued, position ${merging.position}`, tone: "merged" }
      : undefined,
    merging.kind === "auto" ? { text: `${OCT.gitMerge} auto-merge on`, tone: "merged" } : undefined,
    merging.kind !== "queued" && merging.hasQueue
      ? { text: `${base} has a merge queue`, tone: "subtle" }
      : undefined,
  ]);
  return parts.length > 0 ? parts : [{ text: "manual", tone: "subtle" }];
}

// A narrow pane keeps a subtle part only when it is the section's whole answer.
function essential(parts: Part[], isNarrow: boolean): Part[] {
  if (!isNarrow) {
    return parts;
  }
  const loud = parts.filter((part) => part.tone !== "subtle");
  return loud.length > 0 ? loud : parts;
}

/** Draws what the watcher last read, and how it is polling. */
export function drawPane(
  $: EngineInterface,
  e: RenderInput<"Pane">,
  seen: Seen,
  now: number,
): RenderElement {
  const { Box, Text, Button, Link } = $.ui.resolve(e);
  const isNarrow = e.props.bodyColumns < NARROW;
  // JSX names the surface's Text resolved above, which the rule misses.
  // oxlint-disable-next-line unicorn/consistent-function-scoping
  const tinted = (part: Part) => <Text color={part.tone}>{part.text}</Text>;
  // oxlint-disable-next-line unicorn/consistent-function-scoping
  const inline = (parts: Part[]) =>
    parts.map((part, index) => (
      <Text color={part.tone}>
        {index === 0 ? "" : SEP}
        {part.text}
      </Text>
    ));
  const section = (label: string, parts: Part[], extra: RenderElement[] = [], isInline = false) => (
    <Box flexDirection="row">
      <Box width={isNarrow ? 2 : LABEL} flexShrink={0}>
        <Text dimColor>{isNarrow ? (ICONS[label] ?? label) : label}</Text>
      </Box>
      <Box flexDirection="column" flexGrow={1}>
        {isInline ? <Text>{inline(parts)}</Text> : parts.map(tinted)}
        {extra}
      </Box>
    </Box>
  );
  const next = seen.due - now;
  const nextText = next >= 60_000 ? `in ${ago(next)}` : "soon";
  let timing = `polled ${since(now - seen.polledAt)} · next ${nextText}`;
  if (isNarrow) {
    timing = `next ${nextText}`;
  }
  if (seen.isPolling) {
    timing = "refreshing…";
  }
  const footer = (
    <Box flexDirection="row" justifyContent="space-between" marginTop={1}>
      <Text dimColor>{timing}</Text>
      <Button key={REFRESH} plain dimColor hotkey="r" label="refresh" onPress={() => undefined} />
    </Box>
  );
  const isNamed = seen.prs.length > 1 || seen.prs.some((pr) => !pr.isBranch);
  const heading = (s: Snapshot) => (
    <Text weight="semibold">
      <Link href={s.url}>
        {isNamed ? nameOf(s.url) : `#${s.pr}`}
        {s.title === "" ? "" : ` ${s.title}`}
      </Link>
    </Text>
  );
  const statusLine = (pr: SeenPr) => {
    const status = statusPartsOf(pr.snapshot, seen.isBusy, pr.error !== undefined);
    return (
      <Text>
        {status.lead === undefined ? undefined : (
          <Text weight="semibold" color={status.lead.tone}>
            {status.lead.text}
            {"  "}
          </Text>
        )}
        {inline(status.parts)}
      </Text>
    );
  };
  const actions = (s: Snapshot) => {
    if (seen.acting?.url === s.url) {
      return <Text color="warning">{`${OCT.dotFill} ${DOING[seen.acting.action]} #${s.pr}…`}</Text>;
    }
    const mode = mergeModeOf(s);
    const isArmed = seen.armed === s.url;
    const buttons = [
      canRerun(s) ? (
        <Button
          key={RERUN}
          hotkey="f"
          label={isNarrow ? "re-run" : "re-run failed"}
          onPress={() => undefined}
        />
      ) : undefined,
      mode === undefined ? undefined : (
        <Button
          key={MERGE}
          hotkey="m"
          variant={isArmed ? "primary" : "secondary"}
          label={mergeLabel(s, mode, isArmed, isNarrow)}
          onPress={() => undefined}
        />
      ),
    ].filter((button) => button !== undefined);
    if (buttons.length === 0) {
      return undefined;
    }
    return (
      <Box flexDirection="row" flexWrap="wrap" columnGap={2}>
        {buttons}
      </Box>
    );
  };
  const detail = (pr: SeenPr) => {
    const s = pr.snapshot;
    const failing = s.checks.filter((check) => check.outcome !== "passed");
    const row = actions(s);
    return (
      <Box flexDirection="column">
        {heading(s)}
        {statusLine(pr)}
        {s.state === "OPEN" && (
          <Box flexDirection="column" marginTop={1}>
            {section(
              "Checks",
              essential(checkParts(s), isNarrow),
              failing
                .toSorted((a, b) => ORDER[a.outcome] - ORDER[b.outcome])
                .map((check) => (
                  <Text>
                    {tinted(MARK[check.outcome])} {check.label}
                  </Text>
                )),
              true,
            )}
            {section("Review", essential(reviewParts(s), isNarrow))}
            {section("Merge", essential(mergeParts(s), isNarrow))}
            {s.muted.length > 0 &&
              section(
                "Muted",
                [],
                [
                  <Button
                    key={MUTED}
                    plain
                    dimColor
                    hotkey="b"
                    label={`${seen.isMutedOpen ? "▾" : "▸"} ${s.muted.length} bot ${s.muted.length === 1 ? "comment" : "comments"}`}
                    onPress={() => undefined}
                  />,
                  ...(seen.isMutedOpen
                    ? s.muted.map((m) => (
                        <Text dimColor>
                          {"  "}
                          {m.author} · {m.reason}
                        </Text>
                      ))
                    : []),
                ],
              )}
            {row === undefined ? undefined : <Box marginTop={1}>{row}</Box>}
          </Box>
        )}
        {seen.notice?.url === s.url && tinted(seen.notice.part)}
        {pr.error !== undefined && (
          <Text color="warning">
            {OCT.alert} last poll failed: {pr.error}
          </Text>
        )}
      </Box>
    );
  };
  // A PR drawn in brief names itself on a Button that a click, or its digit, draws in full.
  const compact = (pr: SeenPr, index: number) => (
    <Box flexDirection="column">
      <Button
        key={`${SELECT}${index}`}
        plain
        {...(index < 9 ? { hotkey: String(index + 1) } : {})}
        onPress={() => undefined}
      >
        <Text weight="semibold">
          {nameOf(pr.snapshot.url)}
          {pr.snapshot.title === "" ? "" : ` ${pr.snapshot.title}`}
        </Text>
      </Button>
      {statusLine(pr)}
    </Box>
  );
  const ended =
    seen.ended.length === 0 ? undefined : (
      <Box flexDirection="column" marginTop={1}>
        <Text dimColor>Ended</Text>
        {seen.ended.map((pr) => (
          <Text dimColor>
            <Link href={pr.url}>{pr.name}</Link> {pr.state.toLowerCase()}
          </Text>
        ))}
      </Box>
    );
  if (seen.prs.length === 0) {
    return (
      <Box flexDirection="column">
        <Text>No pull request for this branch</Text>
        {seen.none === undefined ? undefined : <Text dimColor>{seen.none}</Text>}
        {ended}
        {footer}
      </Box>
    );
  }
  const detailed = detailedIndexOf(seen);
  return (
    <Box flexDirection="column">
      {seen.prs.map((pr, index) => {
        const isDetailed = index === detailed;
        return (
          <Box flexDirection="row" marginTop={index === 0 ? 0 : 1}>
            {seen.prs.length > 1 && (
              <Box width={2} flexShrink={0}>
                {isDetailed && <Text color="claude">▌</Text>}
              </Box>
            )}
            <Box flexDirection="column" flexGrow={1}>
              {isDetailed ? detail(pr) : compact(pr, index)}
            </Box>
          </Box>
        );
      })}
      {ended}
      {footer}
    </Box>
  );
}
