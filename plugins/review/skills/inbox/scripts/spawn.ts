#!/usr/bin/env bun

import { Command } from "@commander-js/extra-typings";
import { buildDispatchArgs, PERMISSION_MODES, parseBackgroundedId } from "./args";
import type { PermissionMode } from "./args";
import { addDispatch, isDispatched, readState, writeState } from "./store";

function resolvePermissionMode(value: string | undefined): PermissionMode | undefined {
  if (value === undefined) {
    return undefined;
  }
  const mode = PERMISSION_MODES.find((m) => m === value);
  if (mode === undefined) {
    console.error(`--permission-mode must be one of: ${PERMISSION_MODES.join(", ")}`);
    process.exit(1);
  }
  return mode;
}

export const program = new Command("spawn")
  .argument("<url>")
  .option(
    "-C, --repo-path <path>",
    "Local clone of the PR's repo; the background session's working directory (the review agent runs `gh pr checkout` here)",
  )
  .option(
    "--data-dir <dir>",
    "Data directory for persistent state (defaults to CLAUDE_PLUGIN_DATA)",
  )
  .option(
    "--permission-mode <mode>",
    `Claude permission mode for the dispatched session (one of ${PERMISSION_MODES.join(", ")}); omit to keep Claude's default`,
  )
  .action(async (url, flags) => {
    const { repoPath, dataDir } = flags;
    const permissionModeFlag = flags.permissionMode;

    if (repoPath == null || repoPath === "") {
      console.error("--repo-path (-C) is required: local clone the review session runs in");
      process.exit(1);
    }

    const permissionMode = resolvePermissionMode(permissionModeFlag);

    const state = await readState(dataDir);
    if (isDispatched(state, url)) {
      console.error(`Already dispatched: ${url}`);
      process.exit(0);
    }

    // Launch the review as a background session, collected in `claude agents`. The
    // harness moves the session into an isolated worktree on its first write (the
    // review agent's `gh pr checkout`), so parallel reviews never share a working
    // tree. Run from the repo clone so `gh` resolves the PR's repository.
    const result = Bun.spawnSync(["claude", ...buildDispatchArgs({ url, permissionMode })], {
      cwd: repoPath,
      stdout: "pipe",
      stderr: "pipe",
    });

    if (result.exitCode !== 0) {
      const stderr = result.stderr.toString().trim();
      console.error(`Failed to launch background review: ${stderr}`);
      process.exit(1);
    }

    const sessionId = parseBackgroundedId(result.stdout.toString());
    if (sessionId == null || sessionId === "") {
      console.error("Warning: launched but could not read the session id from claude output");
    }

    addDispatch(state, { url, sessionId, dispatchedAt: new Date().toISOString() });
    try {
      await writeState(state, dataDir);
    } catch (error) {
      // The session is already running but never got recorded. Stop it so the dedup
      // set and the live sessions stay consistent. Otherwise the next dispatch sees
      // an unrecorded URL and launches a duplicate review.
      if (sessionId != null && sessionId !== "") {
        Bun.spawnSync(["claude", "stop", sessionId], { stdout: "pipe", stderr: "pipe" });
      }
      throw error;
    }

    console.log(JSON.stringify({ sessionId, url, repoPath }, null, 2));
  });

if (import.meta.main) {
  await program.parseAsync();
}
