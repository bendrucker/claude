#!/usr/bin/env bun

import type { SyncHookJSONOutput } from "@anthropic-ai/claude-agent-sdk";
import { $ } from "bun";
import { carriedMerge, glabForge } from "../skills/stack/scripts/stack";
import { commandsOf, hasFlag, parseCommands, positionals } from "./command-segments";
import { bashCommand, isPreToolUse, readHookInput } from "./hook-input";

export type Check = (
  branch: string,
  head: string,
) => Promise<{ iid: number; parent: number } | null>;

async function git(cwd: string, ...args: string[]): Promise<string | null> {
  const r = await $`git -C ${cwd} ${args}`.nothrow().quiet();
  return r.exitCode === 0 ? r.stdout.toString().trim() : null;
}

/** The local branch a `git push` command sends: its first refspec's source, else the current branch. */
export function pushedBranch(command: string, current: string | null): string | null {
  for (const push of commandsOf(parseCommands(command), "git")) {
    const [sub, , refspec] = positionals(push);
    if (sub !== "push" || hasFlag(push, "-C", "--delete", "-d", "--tags", "--all", "--mirror")) {
      continue;
    }
    const source = refspec?.replace(/^\+/, "").split(":")[0];
    if (source == null || source === "" || source === "HEAD") {
      return current;
    }
    return source.replace(/^refs\/heads\//, "");
  }
  return null;
}

export async function guard(command: string, cwd: string, check: Check): Promise<string | null> {
  const branch = pushedBranch(command, await git(cwd, "branch", "--show-current"));
  if (branch == null) {
    return null;
  }
  const head = await git(cwd, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`);
  if (head == null) {
    return null;
  }
  const carried = await check(branch, head).catch(() => null);
  if (carried == null) {
    return null;
  }
  return `!${carried.parent} already merged, and ${branch} (!${carried.iid}) still carries its commits, so this push would put them back in !${carried.iid}'s diff. Load gitlab:stack and run restack on !${carried.iid}, which replays and pushes the branch's own commits, unpushed ones included.`;
}

function trunkOf(cwd: string): Promise<string> {
  return git(cwd, "symbolic-ref", "--short", "refs/remotes/origin/HEAD").then(
    (ref) => ref?.replace(/^origin\//, "") ?? "main",
  );
}

async function main(): Promise<void> {
  const input = await readHookInput(isPreToolUse, "push");
  const command = input == null ? null : bashCommand(input.tool_input);
  if (input == null || command == null) {
    return;
  }
  const remote = await git(input.cwd, "remote", "get-url", "origin");
  if (remote == null || remote.includes("github.com")) {
    return;
  }
  process.chdir(input.cwd);
  const trunk = await trunkOf(input.cwd);
  const reason = await guard(command, input.cwd, (branch, head) =>
    carriedMerge(glabForge(), trunk, branch, head),
  );
  if (reason == null) {
    return;
  }
  const output: SyncHookJSONOutput = {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: reason,
    },
  };
  process.stdout.write(`${JSON.stringify(output)}\n`);
}

if (import.meta.main) {
  main().catch(console.error);
}
