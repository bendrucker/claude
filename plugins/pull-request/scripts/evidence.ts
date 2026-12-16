// Whether a PR body carries an evidence section: what the session ran and what
// it showed, so a reviewer can judge the change without re-running it.

import type { RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { toString } from "mdast-util-to-string";
import { gfm } from "micromark-extension-gfm";

// A template's own testing section holds the evidence on a repo that has one.
const EVIDENCE_HEADING = /^(?:evidence|testing|test plan|verification)$/i;

/** Whether the body has an evidence heading with something under it. */
export function hasEvidence(body: string): boolean {
  const root = fromMarkdown(body, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
  const nodes: RootContent[] = root.children;
  for (const [index, node] of nodes.entries()) {
    if (node.type !== "heading" || !EVIDENCE_HEADING.test(toString(node).trim())) {
      continue;
    }
    const next = nodes[index + 1];
    if (next !== undefined && next.type !== "heading") {
      return true;
    }
  }
  return false;
}

/** Why a body with no evidence section passed. */
export type EvidenceWaiver = "no-body" | "endorsed" | "current-body";

export interface EvidenceVerdict {
  missing: boolean;
  waiver: EvidenceWaiver | null;
}

export interface EvidenceSources {
  /**
   * Whether the command creates the PR (true) or edits one (false). Null for a
   * draft, which is for a new PR when the branch has none.
   */
  creates: boolean | null;
  /** Whether Ben approved exactly this body. */
  endorsed: (body: string) => Promise<boolean>;
  /** The body on the branch's PR, or null when there is none to read. */
  currentBody: () => Promise<string | null>;
}

/**
 * A new PR must carry evidence. A replaced body must keep evidence the PR
 * already shows, so a PR opened before the requirement, or by hand, can still
 * be edited. The lookups run only for a body without evidence.
 */
export async function judgeEvidence(
  body: string,
  sources: EvidenceSources,
): Promise<EvidenceVerdict> {
  if (hasEvidence(body)) {
    return { missing: false, waiver: null };
  }
  if (sources.creates === false && body.trim() === "") {
    return { missing: false, waiver: "no-body" };
  }
  if (await sources.endorsed(body)) {
    return { missing: false, waiver: "endorsed" };
  }
  if (sources.creates !== true) {
    const current = await sources.currentBody();
    const newPr = current === null && sources.creates === null;
    if (!newPr && (current === null || !hasEvidence(current))) {
      return { missing: false, waiver: "current-body" };
    }
  }
  return { missing: true, waiver: null };
}

export const EVIDENCE_REASON =
  "The body has no `## Evidence` section. End it with one that shows what you ran to check the change and what it showed: the commands in a fenced block with their real output, trimmed to the lines that prove the point, any manual or end-to-end check as one line saying what you observed, and a `Not verified:` line naming what you didn't check. Use only runs from this session. When you checked nothing, say so under the heading.";
