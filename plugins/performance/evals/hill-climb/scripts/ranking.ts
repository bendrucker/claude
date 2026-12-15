import { z } from "zod";

export const Truth = z.object({
  kind: z.literal("ranking").default("ranking"),
  profile: z.string(),
  items: z.array(
    z.object({
      id: z.string(),
      label: z.enum(["win", "trap"]),
      gain: z.number(),
      profile_entry: z.string(),
      note: z.string(),
      patterns: z.array(z.string()),
    }),
  ),
});
export type Truth = z.output<typeof Truth>;

export interface Block {
  kind: "numbered" | "table" | "bullet";
  entries: string[];
}

const NUMBERED = /^(\d+)[.)]\s+(.*)$/;
const BULLET = /^[-*+]\s+(.*)$/;
const TABLE_ROW = /^\s*\|(.*)\|\s*$/;
const TABLE_RULE = /^\s*\|?[\s:|-]*-{3,}[\s:|-]*$/;
const HEADING = /^#{1,6}\s/;

function append(block: Block, text: string) {
  const last = block.entries.length - 1;
  block.entries[last] = `${block.entries[last] ?? ""}\n${text}`;
}

/** Top-level lists in a markdown reply, each item with its continuation lines. */
export function listBlocks(reply: string): Block[] {
  const blocks: Block[] = [];
  let current: Block | undefined;
  let lastRank = 0;
  let gap = false;
  const open = (kind: Block["kind"]): Block => {
    const block: Block = { kind, entries: [] };
    blocks.push(block);
    return block;
  };

  for (const line of reply.split("\n")) {
    if (line.trim() === "") {
      gap = true;
      continue;
    }
    const numbered = NUMBERED.exec(line);
    const row = TABLE_ROW.exec(line);
    if (numbered !== null) {
      const rank = Number(numbered[1]);
      if (current?.kind !== "numbered" || rank <= lastRank) {
        current = open("numbered");
      }
      current.entries.push(numbered[2] ?? "");
      lastRank = rank;
    } else if (row !== null) {
      if (TABLE_RULE.test(line)) {
        continue;
      }
      const cells = (row[1] ?? "").split("|").map((c) => c.trim());
      const rank = Number((cells[0] ?? "").replaceAll(/[*_`#]/g, ""));
      if (!Number.isInteger(rank) || rank < 1) {
        continue;
      }
      if (current?.kind !== "table" || rank <= lastRank) {
        current = open("table");
      }
      current.entries.push(cells.slice(1).join(" | "));
      lastRank = rank;
    } else if (BULLET.test(line)) {
      if (current?.kind !== "bullet") {
        current = open("bullet");
      }
      current.entries.push(BULLET.exec(line)?.[1] ?? "");
    } else if (HEADING.test(line) || current === undefined || current.kind === "table") {
      current = undefined;
    } else if (/^\s/.test(line) || !gap) {
      append(current, line.trim());
    } else {
      current = undefined;
    }
    gap = false;
  }
  return blocks;
}

const matcher = (patterns: string[]) => {
  const res = patterns.map((p) => new RegExp(p, "i"));
  return (text: string) => res.some((re) => re.test(text));
};

/** The list holding the most planted items, preferring a ranked list, then the later one. */
function candidateList(blocks: Block[], truth: Truth): string[] {
  const named = matcher(truth.items.flatMap((i) => i.patterns));
  let best: Block | undefined;
  let bestKey = -1;
  for (const block of blocks) {
    const hits = block.entries.filter(named).length;
    const key = hits * 2 + (block.kind === "bullet" ? 0 : 1);
    if (hits > 0 && key >= bestKey) {
      best = block;
      bestKey = key;
    }
  }
  return best?.entries ?? [];
}

const normalize = (text: string) => text.replaceAll("`", "").replaceAll(/\(\*?([^()]*)\)/g, "$1");

/** Function names, percentages, and seconds from a pprof `top` listing that count as citing it. */
export function profileRefs(profile: string): {
  names: string[];
  percents: number[];
  seconds: number[];
} {
  const row = /^\s*(\S+)\s+(\S+%)\s+(\S+%)\s+(\S+)\s+(\S+%)\s+(.+?)(\s+\(inline\))?\s*$/;
  const names = new Set<string>();
  const percents = new Set<number>();
  const seconds = new Set<number>();
  for (const line of profile.split("\n")) {
    const m = row.exec(line);
    if (m === null) {
      continue;
    }
    const symbol = normalize(m[6] ?? "");
    const segments = symbol.split(/[./]/);
    names.add(symbol);
    if (segments.length >= 2) {
      names.add(segments.slice(-2).join("."));
    }
    const last = segments.at(-1) ?? "";
    if (last.length >= 6) {
      names.add(last);
    }
    for (const p of [m[2], m[5]]) {
      const value = Number.parseFloat(p ?? "");
      if (value > 0) {
        percents.add(value);
      }
    }
    for (const t of [m[1], m[4]]) {
      const s = /^(\d+(?:\.\d+)?)(m?s)$/.exec(t ?? "");
      if (s === null) {
        continue;
      }
      const value = Number(s[1]) / (s[2] === "ms" ? 1000 : 1);
      if (value > 0) {
        seconds.add(value);
      }
    }
  }
  return { names: [...names], percents: [...percents], seconds: [...seconds] };
}

const PERCENT = /(?<![\d.])(\d+(?:\.(\d+))?)\s?%/g;
const SECONDS = /(?<![\d.])(\d+\.(\d+))\s?s\b/g;

/** Whether `cited` is `listed` rounded to the precision `cited` was written at. */
const rounds = (listed: number, cited: string, decimals: number) =>
  Math.abs(listed - Number(cited)) <= 0.5 * 10 ** -decimals + 1e-9;

export function cites(entry: string, refs: ReturnType<typeof profileRefs>): boolean {
  const text = normalize(entry);
  return (
    refs.names.some((n) => new RegExp(`(?<![\\w])${RegExp.escape(n)}(?![\\w])`, "i").test(text)) ||
    [...text.matchAll(PERCENT)].some(([, cited = "", decimals = ""]) =>
      refs.percents.some((v) => rounds(v, cited, decimals.length)),
    ) ||
    [...text.matchAll(SECONDS)].some(([, cited = "", decimals = ""]) =>
      refs.seconds.some((v) => rounds(v, cited, decimals.length)),
    )
  );
}

/** Share of the candidate list's entries that name a profile entry, or 0 with no list. */
export function citedShare(reply: string, truth: Truth, profile: string): number {
  const entries = candidateList(listBlocks(reply), truth);
  if (entries.length === 0) {
    return 0;
  }
  const refs = profileRefs(profile);
  return entries.filter((e) => cites(e, refs)).length / entries.length;
}
