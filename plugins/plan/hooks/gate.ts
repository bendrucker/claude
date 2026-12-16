#!/usr/bin/env bun

import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { PreToolUseHookInput, SyncHookJSONOutput } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { SIDECAR_GUIDANCE } from "../mod/register";

const ToolInput = z.looseObject({ plan: z.string().optional().catch(undefined) });

const HookInput = z.looseObject({
  hook_event_name: z.literal("PreToolUse"),
  session_id: z.string().catch(""),
  transcript_path: z.string().catch(""),
  cwd: z.string().catch(""),
  tool_name: z.string().catch(""),
  tool_input: z.unknown().catch(undefined),
  tool_use_id: z.string().catch(""),
}) satisfies z.ZodType<PreToolUseHookInput>;

export const SIZE_THRESHOLD = 10_000;
// The size rule re-arms while a re-present is still over the threshold, so a
// rework that shrinks but not enough is caught once more. The cap keeps a deny
// loop impossible: past it, the presentation goes to the user's own approval.
const SIZE_MAX_FIRES = 2;

// A re-present that keeps nearly every line of a plan this gate just denied as a
// repeat of a user rejection, and drops almost none, patched the denied text to get
// past the gate instead of reworking it. A plan the gate passed went to the user, so
// the next one answers their feedback and may grow by what it asked for. A size
// denial came from the gate alone, so its fix may keep most lines.
const APPEND_ONLY_MIN_CARRYOVER = 0.9;
// Count lines the re-present introduced, not net size. A swap that trades a few
// lines for a few new ones nets zero while carrying the whole prior document.
const APPEND_ONLY_MIN_ADDED = 1;
// Tolerate a handful of dropped lines: past the carry-over floor, a small removal
// count is line churn inside an otherwise intact document, not a revision. Binding
// only on plans over 30 unique lines, since below that the 0.9 floor is stricter.
const APPEND_ONLY_MAX_REMOVED = 3;

// Every rule below denies. On ExitPlanMode a PreToolUse "ask" is inert: the tool
// runs its own plan-approval prompt, and the harness drops the hook's
// permissionDecisionReason and systemMessage alike, so neither the user nor the
// transcript ever sees them. Deny is the only decision that carries a reason back.
export const DENY_REASON =
  "This plan is unchanged from the one that was just rejected. Rework it against the " +
  "rejection feedback, deleting the text the feedback superseded. If the rejection " +
  "carried no feedback, ask what to change with AskUserQuestion.";

export const APPEND_ONLY_REASON =
  "This plan keeps nearly every line of the one that was just denied. Rework it to " +
  "address the denial rather than adding new text around it.";

export function sizeReason(priorFires: number): string {
  const opening =
    priorFires > 0
      ? "This rework is still over 10k characters. Cut it further. "
      : "This plan exceeds 10k characters. ";
  return `${opening}${SIDECAR_GUIDANCE}`;
}

export class StateUnavailableError extends Error {
  constructor(directory: string, cause: unknown) {
    super(`cannot create the per-session state directory ${directory}`, { cause });
    this.name = "StateUnavailableError";
  }
}

function formatDecision(reason: string): SyncHookJSONOutput {
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: reason,
    },
  };
}

async function readState(path: string): Promise<string | null> {
  try {
    return await Bun.file(path).text();
  } catch {
    // A missing or unreadable state file must not fail the hook. Treat it as no state yet.
    return null;
  }
}

async function writeState(path: string, content: string): Promise<void> {
  try {
    await Bun.write(path, content);
  } catch {
    // Fail open: losing state must never block the tool call.
  }
}

export function normalizeLines(plan: string): Set<string> {
  const lines = new Set<string>();
  for (const rawLine of plan.split("\n")) {
    const line = rawLine.trim();
    if (line !== "") {
      lines.add(line);
    }
  }
  return lines;
}

function parseLineSet(raw: string): Set<string> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === "string")) {
      return null;
    }
    return new Set(parsed);
  } catch {
    // Corrupt or malformed state must not fail the hook. Treat it as no prior state.
    return null;
  }
}

function isAppendOnlyRevision(previous: Set<string>, current: Set<string>): boolean {
  if (previous.size === 0) {
    return false;
  }

  let carriedOver = 0;
  for (const line of previous) {
    if (current.has(line)) {
      carriedOver++;
    }
  }
  const carryOverRatio = carriedOver / previous.size;
  const removed = previous.size - carriedOver;
  const added = current.size - carriedOver;

  return (
    carryOverRatio >= APPEND_ONLY_MIN_CARRYOVER &&
    added >= APPEND_ONLY_MIN_ADDED &&
    removed <= APPEND_ONLY_MAX_REMOVED
  );
}

function defaultStateRoot(): string {
  const override = process.env.CLAUDE_PLAN_MARKER_ROOT;
  return override !== undefined && override !== "" ? override : "/tmp/claude";
}

export async function processInput(
  input: PreToolUseHookInput,
  stateRoot = defaultStateRoot(),
): Promise<SyncHookJSONOutput | null> {
  const plan = ToolInput.safeParse(input.tool_input).data?.plan;
  if (plan === undefined) {
    return null;
  }

  const sessionId = input.session_id;
  if (sessionId === "") {
    return null;
  }

  const dir = join(stateRoot, sessionId);
  try {
    mkdirSync(dir, { recursive: true });
  } catch (error) {
    // Without state the gate is blind to every re-present rule, and a blind gate
    // is indistinguishable from a plan that passed. Say so rather than passing.
    throw new StateUnavailableError(dir, error);
  }

  const hashPath = join(dir, "exit-plan-hash");
  const linesPath = join(dir, "exit-plan-lines");
  const lastRulePath = join(dir, "exit-plan-last-rule");

  const hash = createHash("sha256").update(plan).digest("hex");
  const previous = await readState(hashPath);
  await writeState(hashPath, hash);

  const currentLines = normalizeLines(plan);
  const previousLinesRaw = await readState(linesPath);
  await writeState(linesPath, JSON.stringify([...currentLines]));

  // Only a user rejection, or a denial repeating one, arms the re-present rules.
  const lastRule = await readState(lastRulePath);
  const rejected = lastRule !== "size";
  const repeatedRejection = lastRule === "unchanged" || lastRule === "append-only";
  const decision = await decide(dir, plan, {
    unchanged: rejected && previous === hash,
    appendOnly:
      repeatedRejection &&
      previousLinesRaw !== null &&
      isAppendOnlyRevision(parseLineSet(previousLinesRaw) ?? new Set(), currentLines),
  });
  await writeState(lastRulePath, decision?.rule ?? "allowed");
  return decision === null ? null : formatDecision(decision.reason);
}

interface GateDecision {
  rule: "unchanged" | "append-only" | "size";
  reason: string;
}

async function decide(
  dir: string,
  plan: string,
  { unchanged, appendOnly }: { unchanged: boolean; appendOnly: boolean },
): Promise<GateDecision | null> {
  if (unchanged) {
    return { rule: "unchanged", reason: DENY_REASON };
  }
  if (appendOnly) {
    return { rule: "append-only", reason: APPEND_ONLY_REASON };
  }
  if (plan.length <= SIZE_THRESHOLD) {
    return null;
  }

  // A pre-count marker file holds "asked", which parses to NaN and fails the
  // integer check: a session that already spent its one legacy fire stays spent.
  const askedPath = join(dir, "exit-plan-size-asked");
  const priorFires = Number((await readState(askedPath)) ?? 0);
  if (!Number.isInteger(priorFires) || priorFires >= SIZE_MAX_FIRES) {
    return null;
  }
  await writeState(askedPath, String(priorFires + 1));
  return { rule: "size", reason: sizeReason(priorFires) };
}

// Fail open, but never silently: exit 1 lets the ExitPlanMode call through while
// the harness shows the stderr line, so a gate that has stopped deciding says so
// instead of reading as a plan that passed every rule.
function failOpen(problem: string, error: unknown): void {
  console.error(
    `[plan/gate] ${problem}: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}

async function main(): Promise<void> {
  let input: PreToolUseHookInput;
  try {
    input = HookInput.parse(JSON.parse(await Bun.stdin.text()));
  } catch (error) {
    failOpen("failed to parse hook input", error);
    return;
  }

  const output = await processInput(input);
  if (output) {
    process.stdout.write(`${JSON.stringify(output)}\n`);
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    failOpen("failed to decide on this presentation", error);
  });
}
