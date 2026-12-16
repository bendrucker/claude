#!/usr/bin/env bun

import { join } from "node:path";
import { repoRoot } from "./repo-root";
import { markdown } from "bun";

const CANDIDATES = ["CONTRIBUTING.md", "contributing.md", ".github/CONTRIBUTING.md"];

export async function findContributing(
  root: string,
): Promise<{ path: string; content: string } | null> {
  for (const candidate of CANDIDATES) {
    const full = join(root, candidate);
    const file = Bun.file(full);
    // oxlint-disable-next-line no-await-in-loop -- first match wins: a later candidate must not be read once an earlier one exists.
    if (await file.exists()) {
      // oxlint-disable-next-line no-await-in-loop -- first match wins: a later candidate must not be read once an earlier one exists.
      return { path: candidate, content: await file.text() };
    }
  }
  return null;
}

if (import.meta.main) {
  const root = repoRoot();
  const result = root === null ? null : await findContributing(root);
  if (result) {
    console.log(`Contributing Guidelines (${result.path}):\n`);
    console.log(markdown.ansi(result.content.trim()));
  }
}
