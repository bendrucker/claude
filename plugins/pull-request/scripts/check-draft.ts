#!/usr/bin/env bun

// Holds a drafted PR body file to the structure limits and the evidence
// requirement as soon as it is written, so a draft is fixed before anyone
// reviews it. A body sent through `gh api` meets no other check.

import { basename, dirname } from "node:path";
import type { SyncHookJSONOutput } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { branchBody } from "./current-body";
import { DRAFT_NAME, endorsementsDir, isEndorsed } from "./endorsement";
import { evidenceReason, judgeEvidence } from "./evidence";
import { judgeLimits } from "./limits-verdict";
import { limitsReason, measureStructure } from "./structure";
import { readTranscript } from "./transcript";
import { eventsRoot, recordValidation } from "./validation-events";

export const DraftInput = z.looseObject({
  session_id: z.string().optional(),
  transcript_path: z.string().optional(),
  tool_input: z.looseObject({ file_path: z.string() }),
});
export type DraftInput = z.infer<typeof DraftInput>;

export interface DraftWaivers {
  /** Where Ben's endorsed bodies are recorded, or null when no record can exist. */
  endorsements: string | null;
  /** The body of the PR for the branch checked out in a directory. */
  branchBody: (cwd: string) => Promise<string | null>;
  /** The session's transcript, for holding fenced evidence to what it ran. */
  transcript?: (path: string | undefined) => Promise<string | null>;
}

const WAIVERS: DraftWaivers = {
  endorsements: endorsementsDir(),
  branchBody,
  transcript: readTranscript,
};

export async function checkDraft(
  input: DraftInput,
  events: string = eventsRoot(),
  waivers: DraftWaivers = WAIVERS,
): Promise<SyncHookJSONOutput | null> {
  const file = input.tool_input.file_path;
  if (!DRAFT_NAME.test(basename(file))) {
    return null;
  }
  const draft = Bun.file(file);
  if (!(await draft.exists())) {
    return null;
  }
  const body = await draft.text();
  let current: Promise<string | null> | undefined;
  const sources = {
    endorsed: (text: string) => isEndorsed(text, waivers.endorsements),
    currentBody: () => (current ??= waivers.branchBody(dirname(file))),
  };
  const { exceeded, waiver } = await judgeLimits(body, sources);
  const evidence = await judgeEvidence(body, {
    ...sources,
    creates: null,
    transcript: async () => (await waivers.transcript?.(input.transcript_path)) ?? null,
  });
  const evidenceProblem = evidenceReason(evidence);
  if (input.session_id !== undefined) {
    const rules = [
      ...(exceeded.length > 0 ? ["structure-limits"] : []),
      ...(evidenceProblem === null ? [] : ["evidence"]),
    ];
    const structure = measureStructure(body);
    await recordValidation(
      {
        sessionId: input.session_id,
        verb: "draft",
        rules,
        structure,
        waiver,
        evidenceWaiver: evidence.waiver,
        evidenceProvenance: evidence.provenance,
      },
      events,
    );
  }
  const reasons = [
    ...(exceeded.length > 0
      ? [
          `Cut it before anyone reviews it, unless Ben asked for the length: then send it to him in a \`review:human\` body review, since his approval lifts the limits for exactly the text he approved. ${limitsReason(exceeded, body)}`,
        ]
      : []),
    ...(evidenceProblem === null ? [] : [evidenceProblem]),
  ];
  if (reasons.length === 0) {
    return null;
  }
  return {
    decision: "block",
    reason: `The PR body draft in \`${file}\` would be denied at create or edit. ${reasons.join(" ")}`,
  };
}

async function main(): Promise<void> {
  const parsed = DraftInput.safeParse(JSON.parse(await Bun.stdin.text()));
  if (!parsed.success) {
    return;
  }
  const output = await checkDraft(parsed.data);
  if (output) {
    process.stdout.write(`${JSON.stringify(output)}\n`);
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(`[pull-request/check-draft] ${String(error)}`);
  });
}
