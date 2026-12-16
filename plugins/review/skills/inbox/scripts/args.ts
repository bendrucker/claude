export const PERMISSION_MODES = ["default", "acceptEdits", "plan", "bypassPermissions"] as const;

export type PermissionMode = (typeof PERMISSION_MODES)[number];

// Build the `claude` args that launch a background review session bound to the
// `review:review` agent. The session collects in `claude agents` and, on its first
// write (the agent's `gh pr checkout`), the harness moves it into an isolated
// worktree, so parallel reviews never share a working tree. `--bg` assigns and
// manages its own session id (it rejects `--session-id`), so the id is read
// back from stdout with parseBackgroundedId rather than supplied. The PR URL is
// the session's initial prompt. The review agent's own initialPrompt drives the
// checkout-and-review workflow.
export function buildDispatchArgs({
  url,
  permissionMode,
}: {
  url: string;
  permissionMode?: PermissionMode | undefined;
}): string[] {
  return [
    "--bg",
    "--agent",
    "review:review",
    ...(permissionMode != null ? ["--permission-mode", permissionMode] : []),
    url,
  ];
}

// Read the short session id `claude --bg` prints ("backgrounded · <id>"),
// which is wrapped in ANSI color codes. Returns null when the line is absent
// (an older claude, or a launch failure that still exited zero).
export function parseBackgroundedId(stdout: string): string | null {
  const match = Bun.stripANSI(stdout).match(/backgrounded[^0-9a-f]*([0-9a-f]{6,})/i);
  return match?.[1] ?? null;
}
