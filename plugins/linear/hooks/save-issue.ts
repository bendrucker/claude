#!/usr/bin/env bun

import type { SyncHookJSONOutput } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import type { Json, JsonObject } from "../../../packages/decode/index";

const Fields = z.record(z.string(), z.json());

export const HookInput = z.looseObject({ tool_input: z.unknown() });
export type HookInput = z.infer<typeof HookInput>;

export interface CreateIssueInput {
  id?: string;
  title?: string;
  team?: string;
  state?: string;
  assignee?: string;
}

// Configured through the plugin's assigned_state and unassigned_state options.
// Empty leaves the state untouched.
export function getDefaultState(assignee: string | undefined): string | undefined {
  const state =
    assignee != null && assignee !== ""
      ? process.env.CLAUDE_PLUGIN_OPTION_ASSIGNED_STATE
      : process.env.CLAUDE_PLUGIN_OPTION_UNASSIGNED_STATE;
  return state === "" ? undefined : state;
}

// Wrapper keys the connector tolerates inconsistently. A single one whose value
// is the real field object is unwrapped to flat top-level keys.
const WRAPPER_KEYS = new Set(["issue", "input", "parameters"]);

function isFieldObject(value: Json | undefined): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export interface NormalizeResult {
  input: CreateIssueInput & JsonObject;
  mutated: boolean;
}

// Mechanical, recoverable shape fixes: unwrap a single recognized wrapper and
// alias issueId to id. Unknown fields are left untouched; an allow/deny-list of
// save_issue fields is too brittle for a hook and drifts against the connector
// schema, so that guidance lives in the skill prose instead.
export function normalizeInput(toolInput: JsonObject): NormalizeResult {
  let mutated = false;
  let input: JsonObject = toolInput;

  const keys = Object.keys(input);
  const wrapperKey = keys.length === 1 ? keys[0] : undefined;
  if (
    wrapperKey != null &&
    wrapperKey !== "" &&
    WRAPPER_KEYS.has(wrapperKey) &&
    isFieldObject(input[wrapperKey])
  ) {
    input = input[wrapperKey];
    mutated = true;
  }

  if ("issueId" in input) {
    const { issueId, ...rest } = input;
    input = "id" in rest ? rest : { ...rest, id: issueId };
    mutated = true;
  }

  return { input, mutated };
}

export function processInput(input: HookInput): SyncHookJSONOutput | null {
  const { input: normalized, mutated } = normalizeInput(
    Fields.safeParse(input.tool_input).data ?? {},
  );
  const { id, title, state, assignee } = normalized;

  // An absent id means create (the connector's save_issue and the local
  // create_issue tool); present id means update.
  const isCreate = id == null || id === "";

  // Unrecoverable: a create with no title cannot proceed. Deny with a message
  // that names neither tool, since this hook fires for both save_issue and
  // create_issue, so the model can recover by supplying title or id.
  if (isCreate && (title == null || title === "")) {
    return {
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason:
          "Creating an issue requires `title`. To update an existing issue instead, pass its `id`.",
      },
    };
  }

  // Inject a default only when creating and state is absent. Never override an
  // explicitly set state.
  const defaultState =
    isCreate && (state == null || state === "") ? getDefaultState(assignee) : undefined;

  if (!mutated && defaultState == null) {
    return null;
  }

  // updatedInput replaces the entire input object and only applies under an
  // "allow" decision, which also bypasses the permission prompt. Echo back every
  // normalized field alongside any injected default state.
  const updatedInput: JsonObject = { ...normalized };
  if (defaultState != null) {
    updatedInput.state = defaultState;
  }

  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "allow",
      updatedInput,
    },
  };
}

async function main(): Promise<void> {
  let input: HookInput;
  try {
    input = HookInput.parse(JSON.parse(await Bun.stdin.text()));
  } catch (error) {
    console.error(
      `[linear/save-issue] Failed to parse hook input: ${error instanceof Error ? error.message : String(error)}`,
    );
    return;
  }

  const output = processInput(input);
  if (output) {
    process.stdout.write(`${JSON.stringify(output)}\n`);
  }
}

if (import.meta.main) {
  main().catch(console.error);
}
