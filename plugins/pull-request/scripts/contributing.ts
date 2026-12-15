#!/usr/bin/env bun

import { execSync } from "node:child_process";
import type { ExecSyncOptions } from "node:child_process";
import { join } from "node:path";
import { markdown } from "bun";

const CANDIDATES = ["CONTRIBUTING.md", "contributing.md", ".github/CONTRIBUTING.md"];

export async function findContributing(
  repoRoot: string,
): Promise<{ path: string; content: string } | null> {
  for (const candidate of CANDIDATES) {
    const full = join(repoRoot, candidate);
    const file = Bun.file(full);
    // oxlint-disable-next-line no-await-in-loop -- first match wins: a later candidate must not be read once an earlier one exists.
    if (await file.exists()) {
      // oxlint-disable-next-line no-await-in-loop -- first match wins: a later candidate must not be read once an earlier one exists.
      return { path: candidate, content: await file.text() };
    }
  }
  return null;
}

function getRepoRoot(): string {
  const options: ExecSyncOptions = { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] };
  return execSync("git rev-parse --show-toplevel", options).toString().trim();
}

if (import.meta.main) {
  const result = await findContributing(getRepoRoot());
  if (result) {
    console.log(`Contributing Guidelines (${result.path}):\n`);
    console.log(markdown.ansi(result.content.trim()));
  }
}
