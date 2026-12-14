import { describe, expect, test } from "bun:test";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { rankComments, rankCommentsWeighted, scoreComment } from "./rank";
import type { SortKey } from "./rank";
import type { Comment } from "./types";

function comment(over: Partial<Comment> = {}): Comment {
  return {
    kind: "line",
    text: "// a comment",
    startLine: 1,
    endLine: 1,
    startColumn: 0,
    endColumn: 12,
    ...over,
  };
}

const commentGen: gs.PrintableGenerator<Comment> = gs
  .record({
    text: gs.text({ maxSize: 40 }),
    startLine: gs.integers({ minValue: 1, maxValue: 100 }),
    span: gs.integers({ minValue: 0, maxValue: 20 }),
  })
  .map(({ text, startLine, span }) => ({
    kind: "line",
    text,
    startLine,
    endLine: startLine + span,
    startColumn: 0,
    endColumn: text.length,
  }));

const sortGen = gs.sampledFrom<SortKey>(["score", "lines", "chars"]);

/** Independent stable sort: descending metric, original index breaks ties. */
function rankOracle<T extends Comment>(comments: T[], sort: SortKey): T[] {
  return comments
    .map((entry, index) => ({ comment: entry, index }))
    .toSorted((a, b) => {
      const diff = scoreComment(b.comment)[sort] - scoreComment(a.comment)[sort];
      return diff !== 0 ? diff : a.index - b.index;
    })
    .map((entry) => entry.comment);
}

describe("scoreComment", () => {
  test("counts lines and chars", () => {
    const c = comment({
      text: "First sentence. Second one! Third?",
      startLine: 10,
      endLine: 13,
    });
    const score = scoreComment(c);
    expect(score.lines).toBe(4);
    expect(score.chars).toBe(c.text.length);
  });

  test("score is dominated by char count with a line-span boost", () => {
    const long = scoreComment(comment({ text: "x".repeat(200), startLine: 1, endLine: 1 }));
    const tall = scoreComment(comment({ text: "x".repeat(10), startLine: 1, endLine: 5 }));
    expect(long.score).toBeGreaterThan(tall.score);
  });

  test("is computed from the comment alone, never surrounding code", () => {
    expect(scoreComment(comment({ text: "// same" }))).toEqual(
      scoreComment(comment({ text: "// same", startColumn: 40 })),
    );
  });
});

describe("rankComments", () => {
  const short = comment({ text: "// hi" });
  const medium = comment({ text: "// a medium length comment here" });
  const long = comment({ text: "x".repeat(120), startLine: 1, endLine: 3 });

  test("sorts descending by score by default", () => {
    expect(rankComments([short, long, medium])).toEqual([long, medium, short]);
  });

  test("sorts by lines when asked", () => {
    const tall = comment({ text: "// tall", startLine: 1, endLine: 9 });
    const wide = comment({ text: "x".repeat(500), startLine: 1, endLine: 1 });
    expect(rankComments([wide, tall], "lines")[0]).toBe(tall);
  });

  test("sorts by chars when asked", () => {
    const tall = comment({ text: "// short", startLine: 1, endLine: 9 });
    const wide = comment({ text: "x".repeat(80), startLine: 1, endLine: 1 });
    expect(rankComments([tall, wide], "chars")[0]).toBe(wide);
  });

  test("is stable for ties and does not mutate the input", () => {
    const a = comment({ text: "// tie", startLine: 1, endLine: 1 });
    const b = comment({ text: "// tie", startLine: 5, endLine: 5 });
    const input = [a, b];
    expect(rankComments(input)).toEqual([a, b]);
    expect(input).toEqual([a, b]);
  });

  test("is a stable non-ascending sort by the chosen metric that leaves the input untouched", () => {
    hegel.test((tc) => {
      const comments = tc.draw(gs.arrays(commentGen));
      const sort = tc.draw(sortGen);
      const before = [...comments];
      const result = rankComments(comments, sort);
      expect(result).toEqual(rankOracle(comments, sort));
      expect(result).not.toBe(comments);
      expect(comments).toEqual(before);
    });
  });
});

describe("rankCommentsWeighted", () => {
  const pathed = (text: string, path: string) => ({ ...comment({ text }), path });

  const pathedGen = gs
    .tuples(commentGen, gs.sampledFrom(["a.ts", "b.ts", "c.ts"]))
    // oxlint-disable-next-line oxc/no-map-spread -- this .map is Hegel's Generator.map, not Array#map; the spread must copy so the generated comment isn't mutated in place.
    .map(([c, path]) => ({ ...c, path }));

  test("matches rankComments when no path has a weight", () => {
    hegel.test((tc) => {
      const comments = tc.draw(gs.arrays(pathedGen));
      const sort = tc.draw(sortGen);
      expect(rankCommentsWeighted(comments, new Map(), sort)).toEqual(rankComments(comments, sort));
    });
  });

  test("a heavy file's comment outranks a longer comment in an unweighted file", () => {
    const short = pathed("// short one", "heavy.ts");
    const long = pathed("// a noticeably longer comment", "light.ts");
    expect(rankCommentsWeighted([long, short], new Map([["heavy.ts", 5]]))).toEqual([short, long]);
  });

  test("a per-comment weight reorders comments sharing a file", () => {
    const short = pathed("// short one", "a.ts");
    const long = pathed("// a noticeably longer comment", "a.ts");
    const weigh = (c: { text: string }) => (c.text === short.text ? 4 : 1);
    expect(rankCommentsWeighted([long, short], new Map(), "score", weigh)).toEqual([short, long]);
  });

  test("is stable for ties and does not mutate the input", () => {
    const a = pathed("// tie", "a.ts");
    const b = pathed("// tie", "b.ts");
    const input = [a, b];
    expect(
      rankCommentsWeighted(
        input,
        new Map([
          ["a.ts", 1],
          ["b.ts", 1],
        ]),
      ),
    ).toEqual([a, b]);
    expect(input).toEqual([a, b]);
  });
});
