#!/usr/bin/env bun

import { join } from "node:path";
import { runCheck, tracked } from "./check";

// Claude Code's sandbox denies writing `.mcp.json` under any writable root, and
// no `allowWrite` entry outranks that deny. A tracked `.mcp.json` therefore
// fails `wt switch --create` in a sandboxed session when git checks it out, so
// plugins declare their servers inline in `.claude-plugin/plugin.json`.
await runCheck(
  async () => ({
    header: [
      "Tracked .mcp.json files. Sandboxed sessions can't check them out into a new worktree.",
      "Move the servers into the plugin's .claude-plugin/plugin.json under mcpServers.",
    ],
    violations: await tracked(":(glob)**/.mcp.json", join(import.meta.dirname, "..")),
  }),
  { success: "No tracked .mcp.json files" },
);
