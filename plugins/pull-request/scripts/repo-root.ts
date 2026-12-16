import { spawnSync } from "node:child_process";

/** The checkout's top level, or null when the session's shell is outside any repo. */
export function repoRoot(cwd = process.cwd()): string | null {
  const result = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : null;
}

// A cloud session's shell can start outside the repo it works on, and a
// skill's context injection that exits non-zero stops the skill from loading.
export const NO_REPO =
  "No git repository at the shell's working directory. Run each git command below as `git -C <checkout>` and each gh command with `-R <owner>/<repo>`.";
