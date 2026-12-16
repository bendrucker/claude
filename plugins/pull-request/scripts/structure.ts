// How much a PR body asks of its reader. Only what a reader sees without
// expanding anything counts: not fenced code, not tables, not <details>.
// Visible words, prose and list items together, are capped.

import type { List, ListItem, Nodes, RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { toString } from "mdast-util-to-string";
import { gfm } from "micromark-extension-gfm";

export interface Structure {
  /** Words in visible paragraphs, headings, and list items. */
  visibleWords: number;
  /** Words in visible paragraphs and headings. */
  proseWords: number;
  /** Words in visible list items. */
  listWords: number;
  /** Words in the longest visible paragraph or list item. */
  maxBlockWords: number;
  /** Inline code spans in visible paragraphs and list items. */
  proseCodeSpans: number;
  /** Words in tables, fenced code, and <details>, which the limits skip. */
  hiddenWords: number;
  /** Inline code spans in visible prose that name a file path. */
  pathSpans: number;
  /** "instead of", "rather than", "so that", and "without" in visible prose. */
  contrastPhrases: number;
  /** Words in the longest Before or After condition, its label excluded. */
  maxConditionWords: number;
}

export type LimitKey =
  | "visibleWords"
  | "maxBlockWords"
  | "proseCodeSpans"
  | "pathSpans"
  | "contrastPhrases"
  | "maxConditionWords";

// One-sided limits fitted against hand-written PRs: a body fails only by
// exceeding them, so terseness is never penalized.
export const LIMITS = {
  visibleWords: 150,
  maxBlockWords: 40,
  proseCodeSpans: 6,
  pathSpans: 1,
  contrastPhrases: 1,
  maxConditionWords: 20,
} as const satisfies Pick<Structure, LimitKey>;

export const LIMIT_LABELS = {
  visibleWords: "visible words",
  maxBlockWords: "longest paragraph or bullet words",
  proseCodeSpans: "inline code spans",
  pathSpans: "file paths in inline code",
  contrastPhrases: "contrast phrases (instead of, rather than, so that, without)",
  maxConditionWords: "words in a Before or After condition",
} as const satisfies Record<LimitKey, string>;

export const LIMIT_KEYS = [
  "visibleWords",
  "maxBlockWords",
  "proseCodeSpans",
  "pathSpans",
  "contrastPhrases",
  "maxConditionWords",
] as const satisfies LimitKey[];
// A span reads as a file path when it has a directory separator or a source
// file extension. A dotted identifier like `opts.cases` is not one.
const PATH_SPAN =
  /^(?!\w+:\/\/)[^\s()]*(?:\/[^\s()]*|\.(?:[cm]?[jt]sx?|json|ya?ml|toml|md|mdx|py|go|rs|rb|sh|zsh|sql|tf|lock|txt|css|html|java|kt|swift|env))$/;

// Contrast connectives Claude stacks to justify a decision. Ben's own PRs
// rarely use two.
const CONTRAST = /\b(?:instead of|rather than|so that|without)\b/gi;

// Before and After state two conditions, the way expected and actual do in a
// bug report. A condition is a block opening on its label, or everything
// under a heading that is only the label.
const CONDITION_LABEL = /^\s*(?:before|after)\s*:/i;
const CONDITION_HEADING = /^\s*(?:before|after)\s*$/i;

const wordSegmenter = new Intl.Segmenter("en", { granularity: "word" });

function countWords(text: string): number {
  let count = 0;
  for (const segment of wordSegmenter.segment(text)) {
    if (segment.isWordLike) {
      count++;
    }
  }
  return count;
}

function countInlineCode(node: Nodes, path = false): number {
  if (node.type === "inlineCode") {
    return !path || PATH_SPAN.test(node.value) ? 1 : 0;
  }
  return "children" in node
    ? node.children.reduce((n, child) => n + countInlineCode(child, path), 0)
    : 0;
}

function countContrast(text: string): number {
  return (text.match(CONTRAST) ?? []).length;
}

// Net <details> nesting an html node adds. A node that opens and closes
// within itself nets zero, so its contents never leak into the visible count.
function detailsDelta(html: string): number {
  return (html.match(/<details[\s>]/gi) ?? []).length - (html.match(/<\/details>/gi) ?? []).length;
}

/** A visible paragraph or list item, by its word count and opening words. */
export interface Block {
  words: number;
  opening: string;
}

interface Tally {
  proseWords: number;
  listWords: number;
  blocks: Block[];
  proseCodeSpans: number;
  hiddenWords: number;
  pathSpans: number;
  contrastPhrases: number;
  conditions: number[];
}

const OPENING_WORDS = 6;

function block(text: string, words: number): Block {
  const opening = text.trim().split(/\s+/).slice(0, OPENING_WORDS).join(" ");
  return { words, opening: words > OPENING_WORDS ? `${opening}…` : opening };
}

// Words in a block that opens on a condition label, the label excluded.
function labeledCondition(text: string, words: number, tally: Tally): void {
  if (CONDITION_LABEL.test(text)) {
    tally.conditions.push(words - 1);
  }
}

function ownChildren(item: ListItem): RootContent[] {
  return item.children.filter((child) => child.type !== "list");
}

function tallyList(list: List, tally: Tally): void {
  for (const item of list.children) {
    const children = ownChildren(item);
    const text = children.map((child) => toString(child)).join(" ");
    const words = countWords(text);
    tally.listWords += words;
    tally.blocks.push(block(text, words));
    tally.proseCodeSpans += children.reduce((n, child) => n + countInlineCode(child), 0);
    tally.pathSpans += children.reduce((n, child) => n + countInlineCode(child, true), 0);
    tally.contrastPhrases += countContrast(text);
    labeledCondition(text, words, tally);
    for (const child of item.children) {
      if (child.type === "list") {
        tallyList(child, tally);
      }
    }
  }
}

function tallyBlocks(nodes: RootContent[], tally: Tally): void {
  let detailsDepth = 0;
  // Index into tally.conditions of the section under a Before or After heading.
  let section: number | null = null;
  const visibleBefore = (): number => tally.proseWords + tally.listWords;
  for (const node of nodes) {
    if (node.type === "html") {
      const delta = detailsDelta(node.value);
      if (delta === 0 && /<details[\s>]/i.test(node.value)) {
        tally.hiddenWords += countWords(node.value.replaceAll(/<[^>]+>/g, " "));
      }
      detailsDepth = Math.max(0, detailsDepth + delta);
      continue;
    }
    if (detailsDepth > 0) {
      tally.hiddenWords += countWords(node.type === "code" ? node.value : toString(node));
      continue;
    }
    const start = visibleBefore();
    if (node.type === "heading") {
      const text = toString(node);
      tally.proseWords += countWords(text);
      section = CONDITION_HEADING.test(text) ? tally.conditions.push(0) - 1 : null;
    } else if (node.type === "paragraph") {
      const text = toString(node);
      const words = countWords(text);
      labeledCondition(text, words, tally);
      tally.proseWords += words;
      tally.blocks.push(block(text, words));
      tally.proseCodeSpans += countInlineCode(node);
      tally.pathSpans += countInlineCode(node, true);
      tally.contrastPhrases += countContrast(text);
    } else if (node.type === "list") {
      tallyList(node, tally);
    } else if (node.type === "table") {
      const cells = node.children.flatMap((row) => row.children.map((cell) => toString(cell)));
      tally.hiddenWords += countWords(cells.join(" "));
    } else if (node.type === "code") {
      tally.hiddenWords += countWords(node.value);
    } else if (node.type === "blockquote") {
      tallyBlocks(node.children, tally);
    }
    if (section !== null && node.type !== "heading") {
      tally.conditions[section] = (tally.conditions[section] ?? 0) + visibleBefore() - start;
    }
  }
}

function tallyBody(body: string): Tally {
  const root = fromMarkdown(body, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
  const result: Tally = {
    proseWords: 0,
    listWords: 0,
    blocks: [],
    proseCodeSpans: 0,
    hiddenWords: 0,
    pathSpans: 0,
    contrastPhrases: 0,
    conditions: [],
  };
  tallyBlocks(root.children, result);
  return result;
}

export function measureStructure(body: string): Structure {
  const tally = tallyBody(body);
  return {
    visibleWords: tally.proseWords + tally.listWords,
    proseWords: tally.proseWords,
    listWords: tally.listWords,
    maxBlockWords: Math.max(0, ...tally.blocks.map((b) => b.words)),
    proseCodeSpans: tally.proseCodeSpans,
    hiddenWords: tally.hiddenWords,
    pathSpans: tally.pathSpans,
    contrastPhrases: tally.contrastPhrases,
    maxConditionWords: Math.max(0, ...tally.conditions),
  };
}

/** Visible paragraphs and list items longer than limit words, longest first. */
export function overlongBlocks(body: string, limit: number): Block[] {
  return tallyBody(body)
    .blocks.filter((b) => b.words > limit)
    .toSorted((a, b) => b.words - a.words);
}

export interface ExceededLimit {
  key: LimitKey;
  label: string;
  measured: number;
  limit: number;
  /** Whether the PR's current body set the limit above the default. */
  fromPr: boolean;
}

/**
 * Limits the structure exceeds. A limit the PR's current body already exceeds
 * holds at that body's value, so an edit is denied only for raising it.
 */
export function exceededLimits(
  structure: Pick<Structure, LimitKey>,
  current: Pick<Structure, LimitKey> | null = null,
): ExceededLimit[] {
  return LIMIT_KEYS.flatMap((key) => {
    const limit = Math.max(LIMITS[key], current?.[key] ?? 0);
    return structure[key] > limit
      ? [
          {
            key,
            label: LIMIT_LABELS[key],
            measured: structure[key],
            limit,
            fromPr: limit > LIMITS[key],
          },
        ]
      : [];
  });
}

// Word counts a model trims to the exact limit tend to land a word or two over
// it, so word limits ask for a few words of margin.
const MARGIN_KEYS: ReadonlySet<LimitKey> = new Set(["visibleWords", "maxBlockWords"]);

function cutDetail(limit: ExceededLimit): string {
  const cut = limit.measured - limit.limit;
  if (!MARGIN_KEYS.has(limit.key)) {
    return `cut ${cut}`;
  }
  return `cut at least ${cut}, aiming for ${limit.limit - Math.max(2, Math.ceil(limit.limit * 0.05))}`;
}

function blockList(limit: ExceededLimit, body: string): string {
  if (limit.key === "maxConditionWords") {
    return ". State each side in one line, like expected and actual in a bug report, or write the one-paragraph layout";
  }
  if (limit.key !== "maxBlockWords" || body === "") {
    return "";
  }
  const blocks = overlongBlocks(body, limit.limit);
  return blocks.length < 2
    ? ""
    : `. ${blocks.length} blocks are over: ${blocks.map((b) => `"${b.opening}" (${b.words})`).join(", ")}`;
}

/** Why a body fails its limits, naming every overlong block when given the body. */
export function limitsReason(exceeded: ExceededLimit[], body = ""): string {
  const detail = exceeded
    .map(
      (limit) =>
        `${limit.label} ${limit.measured} > ${limit.limit}, ${cutDetail(limit)}${blockList(limit, body)}`,
    )
    .join("; ");
  const raised = exceeded.some(({ fromPr }) => fromPr)
    ? " A limit the PR's current body already exceeds holds at that body's count."
    : "";
  return `The body is over its structure limits (${detail}).${raised} Tables, fenced output, and \`<details>\` don't count. Make every cut in one rewrite.`;
}
