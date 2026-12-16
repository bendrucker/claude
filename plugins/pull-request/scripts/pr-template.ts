#!/usr/bin/env bun

import { join } from "node:path";
import { repoRoot } from "./repo-root";
import { markdown } from "bun";
import { z } from "zod";

export const Provider = z.enum(["github", "gitlab"]);
export type Provider = z.infer<typeof Provider>;

const TEMPLATE_PATHS: Record<Provider, string[]> = {
  github: [
    ".github/PULL_REQUEST_TEMPLATE.md",
    ".github/pull_request_template.md",
    "PULL_REQUEST_TEMPLATE.md",
    "pull_request_template.md",
    "docs/pull_request_template.md",
  ],
  gitlab: [
    ".gitlab/merge_request_templates/Default.md",
    ".gitlab/merge_request_templates/default.md",
  ],
};

export async function findTemplate(provider: Provider, root: string): Promise<string | null> {
  const paths = TEMPLATE_PATHS[provider];
  for (const p of paths) {
    const full = join(root, p);
    const file = Bun.file(full);
    // oxlint-disable-next-line no-await-in-loop -- first match wins: a later candidate must not be read once an earlier one exists.
    if (await file.exists()) {
      // oxlint-disable-next-line no-await-in-loop -- first match wins: a later candidate must not be read once an earlier one exists.
      return file.text();
    }
  }
  return null;
}

if (import.meta.main) {
  const root = repoRoot();
  if (root === null) {
    process.exit(0);
  }
  const provider = Provider.safeParse(process.argv[2]).data ?? "github";
  const template = await findTemplate(provider, root);
  if (template != null && template !== "") {
    process.stdout.write(markdown.ansi(template));
  }
}
