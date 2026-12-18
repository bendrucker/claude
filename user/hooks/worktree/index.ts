#!/usr/bin/env npx tsx

import type { SyncHookJSONOutput } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { readHookInput } from "../../scripts/hook-input";
import type { HookInput } from "../../scripts/hook-input";
import { timeHook } from "../../../packages/hooks/index";
import { QUOTED_SPAN, TOKEN, stripHeredocs, unquote } from "../../scripts/shell-tokens";

const BashInput = z.looseObject({ command: z.string().optional().catch(undefined) });

const ALLOWED_SUBCOMMANDS = new Set(["list", "prune", "unlock"]);
const REPLACED_SUBCOMMANDS = new Set(["add", "remove"]);
const TMP_TARGET = /(^|\/)tmp\//;
const UNEXPANDED_VAR_TARGET = /^\$\{?\w+\}?\//;
const AGENT_WORKTREE_TARGET = /(^|\/)\.worktrees\//;

function stripQuoted(command: string): string {
  return command.replace(QUOTED_SPAN, " ");
}

function tokensAfter(command: string, invocation: RegExp): string[] {
  const after = stripHeredocs(command).split(invocation)[1];
  if (after === undefined) {
    return [];
  }
  return (after.match(TOKEN) ?? []).map(unquote);
}

function isExemptTarget(token: string): boolean {
  return TMP_TARGET.test(token) || UNEXPANDED_VAR_TARGET.test(token);
}

export function isThrowawayAdd(command: string): boolean {
  return tokensAfter(command, /\bgit\s+worktree\s+add\b/).some(isExemptTarget);
}

export function isThrowawayRemove(command: string): boolean {
  return tokensAfter(command, /\bgit\s+worktree\s+remove\b/).some(
    (tok) => isExemptTarget(tok) || AGENT_WORKTREE_TARGET.test(tok),
  );
}

export function formatDenyOutput(subcommand: string): SyncHookJSONOutput {
  const base = `Use the worktrunk skill (/worktrunk) instead of \`git worktree ${subcommand}\`.`;
  let reason: string;
  if (subcommand === "add") {
    reason = `${base} For a throwaway verification checkout, add it under \`tmp/\`.`;
  } else if (subcommand === "remove") {
    reason = `${base} Throwaway worktrees under \`tmp/\` or \`.worktrees/\` may be removed directly.`;
  } else {
    reason = base;
  }
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: reason,
    },
  };
}

export function formatAskOutput(): SyncHookJSONOutput {
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason:
        "Prefer the worktrunk skill (/worktrunk) over `git worktree`. Continue only if worktrunk does not support this operation.",
    },
  };
}

export function processInput(input: HookInput): SyncHookJSONOutput | null {
  const command = BashInput.safeParse(input.tool_input).data?.command;
  if (command == null || command === "") {
    return null;
  }

  const match = stripQuoted(stripHeredocs(command)).match(/\bgit\s+worktree\s+(\w+)/);
  const subcommand = match?.[1];
  if (subcommand == null || subcommand === "") {
    return null;
  }
  if (ALLOWED_SUBCOMMANDS.has(subcommand)) {
    return null;
  }
  if (subcommand === "add" && isThrowawayAdd(command)) {
    return null;
  }
  if (subcommand === "remove" && isThrowawayRemove(command)) {
    return null;
  }
  if (REPLACED_SUBCOMMANDS.has(subcommand)) {
    return formatDenyOutput(subcommand);
  }

  return formatAskOutput();
}

async function main(): Promise<void> {
  let input: HookInput;
  try {
    input = await readHookInput("worktree");
  } catch (error) {
    console.error(
      `[worktree] Failed to parse hook input: ${error instanceof Error ? error.message : String(error)}`,
    );
    return;
  }

  const output = await timeHook("worktree", input, () => processInput(input));
  if (output) {
    process.stdout.write(`${JSON.stringify(output)}\n`);
  }
}

if (import.meta.main) {
  main().catch(console.error);
}
