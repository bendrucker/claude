#!/usr/bin/env bun

// Records the PR body drafts Ben approves in a `review:human` review. The
// structure limits then pass that exact text at create or edit.

import { z } from "zod";
import { approvedDrafts, endorse, endorsementsDir, recordEndorsement } from "./endorsement";
import { eventsRoot } from "./validation-events";

export const PromptInput = z.looseObject({
  prompt: z.string(),
  cwd: z.string().optional(),
  session_id: z.string().optional(),
});
export type PromptInput = z.infer<typeof PromptInput>;

/** The number of drafts the prompt endorsed. */
export async function endorsePrompt(
  input: PromptInput,
  dir: string | null = endorsementsDir(),
  events: string = eventsRoot(),
): Promise<number> {
  if (dir === null) {
    return 0;
  }
  const approval = approvedDrafts(input.prompt, input.cwd ?? process.cwd());
  if (approval === null) {
    return 0;
  }
  const results = await Promise.all(
    approval.files.map(async (file) => {
      const draft = Bun.file(file);
      if (!(await draft.exists())) {
        return false;
      }
      await endorse(await draft.text(), dir);
      return true;
    }),
  );
  const endorsed = results.filter(Boolean).length;
  if (input.session_id !== undefined && endorsed > 0) {
    await recordEndorsement(
      { sessionId: input.session_id, source: approval.source, files: endorsed },
      events,
    );
  }
  return endorsed;
}

async function main(): Promise<void> {
  const parsed = PromptInput.safeParse(JSON.parse(await Bun.stdin.text()));
  if (parsed.success) {
    await endorsePrompt(parsed.data);
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(`[pull-request/endorse] ${String(error)}`);
  });
}
