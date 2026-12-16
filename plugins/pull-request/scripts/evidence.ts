// Whether a PR body's evidence section shows why the change is right, so a
// reviewer can judge it without re-running it. Evidence takes whatever form fits
// the change: a screenshot, a table of measurements, a link to a run, command
// output, or an observation in prose. The section is optional, since one
// observation reads best as a sentence in the body. When present, it must hold
// one of those forms, and must not assert results, echo the diff, or show output
// the session never printed.

import type { RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { toString } from "mdast-util-to-string";
import { gfm } from "micromark-extension-gfm";
import { visit } from "unist-util-visit";
import { z } from "zod";

// A template's own testing section holds the evidence on a repo that has one.
const EVIDENCE_HEADING = /^(?:evidence|testing|test plan|verification)$/i;

export interface EvidenceSection {
  /** The section's markdown, heading excluded, for comparing two bodies. */
  text: string;
  /** Paragraph and list-item text outside fences, one entry per line. */
  prose: string[];
  /** Each fenced block's info-string language and lines. */
  fences: Fence[];
  /** Artifacts outside fences that a reviewer can open or read: images, tables, links. */
  shown: Artifact[];
}

export type Artifact = "image" | "table" | "link";

export interface Fence {
  lang: string | null;
  lines: string[];
}

function parse(body: string): RootContent[] {
  return fromMarkdown(body, {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  }).children;
}

// An HTML image or recording, as GitHub renders an uploaded screenshot or video.
const HTML_MEDIA = /<(?:img|video|picture)\b/i;

function artifacts(node: RootContent, out: Artifact[]): void {
  visit(node, (child) => {
    if (child.type === "table") {
      out.push("table");
      return "skip";
    }
    if (
      child.type === "image" ||
      child.type === "imageReference" ||
      (child.type === "html" && HTML_MEDIA.test(child.value))
    ) {
      out.push("image");
    } else if (child.type === "link" || child.type === "linkReference") {
      out.push("link");
    }
    return undefined;
  });
}

// Task-list items restate a checklist, not a result, so they add no prose. A
// table's cells are measurements, not sentences.
function proseLines(node: RootContent, out: string[]): void {
  if (node.type === "code" || node.type === "table") {
    return;
  }
  if (node.type === "list") {
    for (const item of node.children) {
      if (typeof item.checked === "boolean") {
        continue;
      }
      for (const child of item.children) {
        proseLines(child, out);
      }
    }
    return;
  }
  for (const line of toString(node).split("\n")) {
    if (line.trim() !== "") {
      out.push(line.trim());
    }
  }
}

/** The first evidence heading's section, or null when the body has none with content. */
export function evidenceSection(body: string): EvidenceSection | null {
  const nodes = parse(body);
  for (const [index, node] of nodes.entries()) {
    if (node.type !== "heading" || !EVIDENCE_HEADING.test(toString(node).trim())) {
      continue;
    }
    const content: RootContent[] = [];
    for (const next of nodes.slice(index + 1)) {
      if (next.type === "heading") {
        break;
      }
      content.push(next);
    }
    if (content.length === 0) {
      continue;
    }
    const start = content[0]?.position?.start.offset ?? 0;
    const end = content.at(-1)?.position?.end.offset ?? start;
    const prose: string[] = [];
    const fences: Fence[] = [];
    const shown: Artifact[] = [];
    for (const child of content) {
      if (child.type === "code") {
        fences.push({
          lang: child.lang ?? null,
          lines: child.value.split("\n"),
        });
      } else {
        proseLines(child, prose);
        artifacts(child, shown);
      }
    }
    return { text: body.slice(start, end), prose, fences, shown };
  }
  return null;
}

// A result asserted in prose. The output that would show it belongs in a fence.
const PASS_CLAIM =
  /\b(?:tests?|specs?|suites?|checks?|lint(?:ing)?|types?|typecheck(?:ing)?|builds?|ci|pipeline)\b[^.\n]{0,30}?\b(?:pass(?:es|ed|ing)?|green|succeed(?:s|ed)?)\b|\ball green\b/i;

// Verification named with nothing observed. A line that goes on to say what was
// seen is long enough to pass.
const VAGUE_CHECK =
  /\b(?:(?:verified|tested|checked|confirmed|validated)(?: it| this| the change)? (?:locally|manually|by hand|on my machine)|(?:manually|locally) (?:verified|tested|checked|confirmed)|works?(?: as expected| as intended| fine| correctly)|no regressions?|smoke[- ]?tested|sanity[- ]?checked|lgtm|everything works)\b/i;
const VAGUE_MAX_WORDS = 10;

const NOT_VERIFIED = /^not verified:\s*(.*)$/i;
const MIN_OBSERVATION_WORDS = 5;
const MIN_GAP_WORDS = 3;

function words(line: string): number {
  return line.split(/\s+/).filter((word) => word !== "").length;
}

const COMMAND = /^\$ +(.+)$/;

// A unified diff's file and hunk headers, which appear only in a pasted diff.
const DIFF_HEADER = /^(?:diff --git |@@ -\d)/;

export type EvidenceFlawId =
  | "claim"
  | "bare-command"
  | "no-substance"
  | "unproven"
  | "diff-echo";

export interface EvidenceFlaw {
  id: EvidenceFlawId;
  detail: string;
}

function quote(line: string): string {
  return line.length > 80 ? `"${line.slice(0, 77)}..."` : `"${line}"`;
}

/** The section's flaws a reader can see without knowing what the session ran. */
export function shapeFlaws(section: EvidenceSection): EvidenceFlaw[] {
  const flaws: EvidenceFlaw[] = [];
  let observed = section.shown.length > 0;
  for (const line of section.prose) {
    const gap = NOT_VERIFIED.exec(line);
    if (gap !== null) {
      observed ||= words(gap[1] ?? "") >= MIN_GAP_WORDS;
    } else if (
      PASS_CLAIM.test(line) ||
      (VAGUE_CHECK.test(line) && words(line) <= VAGUE_MAX_WORDS)
    ) {
      flaws.push({ id: "claim", detail: quote(line) });
    } else if (words(line) >= MIN_OBSERVATION_WORDS) {
      observed = true;
    }
  }
  for (const fence of section.fences) {
    const content = fence.lines.map((line) => line.trim()).filter((line) => line !== "");
    const output = content.filter((line) => !COMMAND.test(line));
    if (content.length === 0) {
      continue;
    }
    if (fence.lang === "diff" || content.some((line) => DIFF_HEADER.test(line))) {
      flaws.push({ id: "diff-echo", detail: quote(content[0] ?? "") });
    } else if (output.length === 0) {
      flaws.push({ id: "bare-command", detail: quote(content[0] ?? "") });
    } else {
      observed = true;
    }
  }
  if (!observed && flaws.length === 0) {
    flaws.push({ id: "no-substance", detail: "" });
  }
  return flaws;
}

/** What the session ran and saw, read from its transcript. */
export interface SessionRecord {
  /** The Bash commands the session ran, whitespace collapsed. */
  commands: string[];
  /** Tool results and the user's own messages, whitespace collapsed. */
  seen: string;
}

// oxlint-disable-next-line no-control-regex -- terminal escape codes are what it strips.
const ANSI = /\u001b\[[0-9;?]*[A-Za-z]/g;

function collapse(text: string): string {
  return text
    .replaceAll(ANSI, "")
    .replaceAll("\r", "")
    .replaceAll(/[ \t]+/g, " ");
}

// A command or read that carries the PR body itself. Its text and output would
// let a body vouch for its own lines.
const BODY_CARRIER = /pr-body|\b(?:gh|glab)\s+(?:pr|mr)\s+(?:create|edit|update)\b/;

const Block = z.looseObject({
  type: z.string().optional(),
  id: z.string().optional(),
  name: z.string().optional(),
  input: z
    .looseObject({
      command: z.unknown().optional(),
      file_path: z.unknown().optional(),
    })
    .optional(),
  tool_use_id: z.string().optional(),
  content: z.unknown().optional(),
  text: z.unknown().optional(),
});
type Block = z.infer<typeof Block>;

const Entry = z.looseObject({
  type: z.string().optional(),
  isMeta: z.boolean().optional(),
  message: z.looseObject({ content: z.union([z.string(), z.array(Block)]).optional() }).optional(),
});
type Entry = z.infer<typeof Entry>;

const TextBlocks = z.array(
  z.looseObject({ type: z.string().optional(), text: z.unknown().optional() }),
);

function blockText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  const blocks = TextBlocks.safeParse(content).data ?? [];
  return blocks
    .map((block) => (block.type === "text" && typeof block.text === "string" ? block.text : ""))
    .join("\n");
}

function parseEntry(line: string): Entry | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
    return null;
  }
  return Entry.safeParse(value).data ?? null;
}

/**
 * The commands and output in a Claude Code transcript, or null when it records
 * no Bash command, as a transcript the session can't see in full does.
 */
export function readSessionRecord(transcript: string): SessionRecord | null {
  const commands: string[] = [];
  const seen: string[] = [];
  const carriers = new Set<string>();
  for (const line of transcript.split("\n")) {
    const entry = parseEntry(line);
    const content = entry?.message?.content;
    if (entry?.type === "assistant" && Array.isArray(content)) {
      for (const block of content) {
        if (block.type !== "tool_use" || block.id === undefined) {
          continue;
        }
        const target = block.name === "Bash" ? block.input?.command : block.input?.file_path;
        if (typeof target === "string" && BODY_CARRIER.test(target)) {
          carriers.add(block.id);
        } else if (block.name === "Bash" && typeof target === "string") {
          commands.push(collapse(target));
        }
      }
    } else if (entry?.type === "user" && entry.isMeta !== true) {
      if (typeof content === "string") {
        seen.push(content);
        continue;
      }
      for (const block of Array.isArray(content) ? content : []) {
        if (block.type === "tool_result" && !carriers.has(block.tool_use_id ?? "")) {
          seen.push(blockText(block.content));
        } else if (block.type === "text" && typeof block.text === "string") {
          seen.push(block.text);
        }
      }
    }
  }
  return commands.length === 0 ? null : { commands, seen: collapse(seen.join("\n")) };
}

// An elision the author marks in trimmed output.
const ELISION = /\s*(?:\.\.\.|…|\[\.\.\.\]|\[…\])\s*/;

/** The fenced lines the session never ran or printed. */
export function unprovenLines(section: EvidenceSection, record: SessionRecord): string[] {
  const unproven: string[] = [];
  for (const raw of section.fences.flatMap((fence) => fence.lines)) {
    const line = collapse(raw).trim();
    if (line === "") {
      continue;
    }
    const command = COMMAND.exec(line)?.[1];
    const proven =
      command === undefined
        ? line
            .split(ELISION)
            .filter((fragment) => fragment !== "")
            .every((fragment) => record.seen.includes(fragment))
        : record.commands.some((ran) => ran.includes(command));
    if (!proven) {
      unproven.push(line);
    }
  }
  return unproven;
}

/** Why a body passed with a flawed evidence section. */
export type EvidenceWaiver = "endorsed" | "current-body";

/** Whether the fenced output was held to the transcript. */
export type Provenance = "checked" | "skipped";

export interface EvidenceVerdict {
  flaws: EvidenceFlaw[];
  waiver: EvidenceWaiver | null;
  provenance: Provenance | null;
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
  /** The session's transcript, or null when it can't be read. */
  transcript?: () => Promise<string | null>;
}

const PASS: EvidenceVerdict = { flaws: [], waiver: null, provenance: null };

/**
 * An evidence section must hold something a reviewer can check. A body without
 * one passes, since a single observation belongs in the paragraph. A section
 * carried over unchanged from the PR is not held to this session's transcript,
 * and Ben's approval waives the check.
 */
export async function judgeEvidence(
  body: string,
  sources: EvidenceSources,
): Promise<EvidenceVerdict> {
  const section = evidenceSection(body);
  if (section === null) {
    return PASS;
  }
  const flaws = shapeFlaws(section);
  let provenance: Provenance | null = null;
  if (section.fences.length > 0) {
    const transcript = (await sources.transcript?.()) ?? null;
    const record = transcript === null ? null : readSessionRecord(transcript);
    provenance = record === null ? "skipped" : "checked";
    if (record !== null) {
      for (const line of unprovenLines(section, record).slice(0, 3)) {
        flaws.push({ id: "unproven", detail: quote(line) });
      }
    }
  }
  if (flaws.length === 0) {
    return { ...PASS, provenance };
  }
  if (await sources.endorsed(body)) {
    return { ...PASS, waiver: "endorsed", provenance };
  }
  if (sources.creates !== true) {
    const current = await sources.currentBody();
    const carried = current === null ? null : evidenceSection(current);
    if (carried !== null && carried.text.trim() === section.text.trim()) {
      return { ...PASS, waiver: "current-body", provenance };
    }
  }
  return { ...PASS, flaws, provenance };
}

const FLAW_REASONS: Record<EvidenceFlawId, (details: string[]) => string> = {
  claim: (details) =>
    `It asserts a result without showing it (${details.join(", ")}). Replace each claim with what you observed that shows the change is right, or drop it: CI reports its own checks.`,
  "bare-command": (details) =>
    `A fenced block shows a command with no output (${details.join(", ")}). Paste the lines of its real output that show the result.`,
  "no-substance": () =>
    "It holds nothing a reviewer can check. Show what proves the change right in the form that fits it, such as a screenshot of a UI change, a benchmark or eval table, a repro before and after, or an observation of the running system. One sentence in the body does for a single observation, so drop the section when that is all there is.",
  "diff-echo": (details) =>
    `A fenced block repeats the diff (${details.join(", ")}). The reviewer already has it. Show what justifies the change instead.`,
  unproven: (details) =>
    `Fenced lines match no command this session ran and no output it printed (${details.join(", ")}). Copy commands and output from this session's tool results, trimmed with \`...\` where needed. Never retype or compose them.`,
};

/** The deny reason for a verdict, or null when the body passes. */
export function evidenceReason(verdict: EvidenceVerdict): string | null {
  if (verdict.flaws.length === 0) {
    return null;
  }
  const byId = new Map<EvidenceFlawId, string[]>();
  for (const flaw of verdict.flaws) {
    byId.set(flaw.id, [...(byId.get(flaw.id) ?? []), flaw.detail]);
  }
  const reasons = [...byId].map(([id, details]) => FLAW_REASONS[id](details));
  return `The \`## Evidence\` section doesn't show what was checked. ${reasons.join(" ")}`;
}
