import { describe, expect, test } from "bun:test";
import { measureStructure as measureForEval } from "../evals/pr-body/structure";
import { exceededLimits, limitsReason, measureStructure, overlongBlocks } from "./structure";
import type { Structure } from "./structure";

const FENCE = "```";

const BODIES: Record<string, string> = {
  empty: "",
  "one paragraph": "Adds an LRU cache to the resolver. Reads fall back to the database.",
  "headings and prose": "## Summary\n\nFixes a bug in `parse`.\n\n## Testing\n\nRan it by hand.",
  "nested list": "- one two three\n  - four `five` six\n- seven\n\n1. eight nine",
  "task list": "- [x] done `a`\n- [ ] pending `b` `c`",
  table: "| a | b |\n| - | - |\n| one two three | four five six |\n\nAfter the table.",
  "fenced output": `Before.\n\n${FENCE}\nlots of words in fenced output here\n${FENCE}\n\nAfter.`,
  "details block":
    "Before.\n\n<details>\n<summary>Log</summary>\n\nHidden `code` words here.\n\n</details>\n\nAfter.",
  "glued details":
    "Before.\n\n<details><summary>Log</summary>Hidden words here.</details>\n\nAfter.",
  "nested details":
    "<details>\n\n<details>\n\ninner words\n\n</details>\n\nouter words\n\n</details>\n\nVisible.",
  blockquote: "> quoted words here with `code`\n\nPlain.",
  "inline code in heading": "## The `cache` layer\n\nBody words.",
  "list item with code block": `- item words\n\n  ${FENCE}\n  code words\n  ${FENCE}`,
  "paths and contrast":
    "Moves `src/cache.ts` and `config.yaml` instead of `opts.cases`, so that reads work.\n\n- Without `scripts/run.sh` (`run()`)\n\n> rather than `a/b`",
};

describe("measureStructure", () => {
  test.each(Object.entries(BODIES))("agrees with the eval measurement: %s", (_name, body) => {
    const evalMeasure = measureForEval(body);
    expect(measureStructure(body)).toEqual({
      visibleWords: evalMeasure.visibleWords,
      proseWords: evalMeasure.proseWords,
      listWords: evalMeasure.listWords,
      maxBlockWords: evalMeasure.maxBlockWords,
      proseCodeSpans: evalMeasure.proseCodeSpans,
      hiddenWords: evalMeasure.hiddenWords,
      pathSpans: evalMeasure.pathSpans,
      contrastPhrases: evalMeasure.contrastPhrases,
      maxConditionWords: 0,
    });
  });

  test.each<[string, string, Structure]>([
    [
      "table cells",
      BODIES.table ?? "",
      {
        visibleWords: 3,
        proseWords: 3,
        listWords: 0,
        maxBlockWords: 3,
        proseCodeSpans: 0,
        hiddenWords: 8,
        pathSpans: 0,
        contrastPhrases: 0,
        maxConditionWords: 0,
      },
    ],
    [
      "details",
      BODIES["details block"] ?? "",
      {
        visibleWords: 2,
        proseWords: 2,
        listWords: 0,
        maxBlockWords: 1,
        proseCodeSpans: 0,
        hiddenWords: 4,
        pathSpans: 0,
        contrastPhrases: 0,
        maxConditionWords: 0,
      },
    ],
    [
      "fenced output",
      BODIES["fenced output"] ?? "",
      {
        visibleWords: 2,
        proseWords: 2,
        listWords: 0,
        maxBlockWords: 1,
        proseCodeSpans: 0,
        hiddenWords: 7,
        pathSpans: 0,
        contrastPhrases: 0,
        maxConditionWords: 0,
      },
    ],
    [
      "list items",
      BODIES["nested list"] ?? "",
      {
        visibleWords: 9,
        proseWords: 0,
        listWords: 9,
        maxBlockWords: 3,
        proseCodeSpans: 1,
        hiddenWords: 0,
        pathSpans: 0,
        contrastPhrases: 0,
        maxConditionWords: 0,
      },
    ],
    [
      "paths and contrast",
      BODIES["paths and contrast"] ?? "",
      {
        visibleWords: 20,
        proseWords: 16,
        listWords: 4,
        maxBlockWords: 12,
        proseCodeSpans: 6,
        hiddenWords: 0,
        pathSpans: 4,
        contrastPhrases: 4,
        maxConditionWords: 0,
      },
    ],
  ])("measures %s", (_name, body, expected) => {
    expect(measureStructure(body)).toEqual(expected);
  });
});

describe("maxConditionWords", () => {
  // dotfiles#1220 opened with Before and After paragraphs of 50 and 70 words.
  const wall = `Before: ${"word ".repeat(49).trim()}\n\nAfter: ${"word ".repeat(69).trim()}`;

  test.each<[string, string, number]>([
    [
      "labeled lines, label excluded",
      "Before: alert to-dos stay open.\n\nAfter: the next pass closes them.",
      5,
    ],
    ["labeled bullets", "- **Before:** one two three\n- **After:** one two", 3],
    ["a wall of text under labels", wall, 69],
    [
      "every block under a Before or After heading",
      "## Before\n\n- one two three four\n- five six\n\n## After\n\nOne.\n\n## Notes\n\nNot a condition at all.",
      6,
    ],
    ["a label mid-sentence", "Works as it did before: no change.", 0],
  ])("measures %s", (_name, body, expected) => {
    expect(measureStructure(body).maxConditionWords).toBe(expected);
  });

  test("points an overlong condition at the expected-and-actual form", () => {
    expect(limitsReason(exceededLimits(measureStructure(wall)), wall)).toContain(
      "words in a Before or After condition 69 > 20, cut 49. State each side in one line",
    );
  });
});

describe("exceededLimits", () => {
  test.each<[string, Parameters<typeof exceededLimits>[0], string[]]>([
    [
      "at every limit",
      {
        visibleWords: 150,
        maxBlockWords: 40,
        proseCodeSpans: 6,
        pathSpans: 1,
        contrastPhrases: 1,
        maxConditionWords: 20,
      },
      [],
    ],
    [
      "visible words only",
      {
        visibleWords: 151,
        maxBlockWords: 40,
        proseCodeSpans: 6,
        pathSpans: 1,
        contrastPhrases: 1,
        maxConditionWords: 20,
      },
      ["visible words"],
    ],
    [
      "every limit",
      {
        visibleWords: 300,
        maxBlockWords: 52,
        proseCodeSpans: 9,
        pathSpans: 2,
        contrastPhrases: 3,
        maxConditionWords: 25,
      },
      [
        "visible words",
        "longest paragraph or bullet words",
        "inline code spans",
        "file paths in inline code",
        "contrast phrases (instead of, rather than, so that, without)",
        "words in a Before or After condition",
      ],
    ],
  ])("%s", (_name, structure, labels) => {
    expect(exceededLimits(structure).map((limit) => limit.label)).toEqual(labels);
  });

  test("list words count toward visible words", () => {
    const prose = Array.from({ length: 3 }, () => "word ".repeat(30).trim()).join("\n\n");
    const list = Array.from({ length: 12 }, () => `- ${"item ".repeat(30).trim()}`).join("\n");
    expect(exceededLimits(measureStructure(`${prose}\n\n${list}`)).map((l) => l.label)).toEqual([
      "visible words",
    ]);
  });
});

describe("limitsReason", () => {
  const words = (n: number, word: string) => Array.from({ length: n }, () => word).join(" ");
  const body = `${words(44, "alpha")}\n\n- ${words(71, "beta")}\n- ${words(43, "gamma")}\n\nShort.`;

  test("overlongBlocks lists every block past the limit, longest first", () => {
    expect(overlongBlocks(body, 40).map((b) => b.words)).toEqual([71, 44, 43]);
    expect(overlongBlocks(body, 40)[0]?.opening).toBe("beta beta beta beta beta beta…");
  });

  test("names every overlong block so one rewrite clears them all", () => {
    const reason = limitsReason(exceededLimits(measureStructure(body)), body);
    expect(reason).toContain(
      'longest paragraph or bullet words 71 > 40, cut at least 31, aiming for 38. 3 blocks are over: "beta beta beta beta beta beta…" (71), "alpha alpha alpha alpha alpha alpha…" (44), "gamma gamma gamma gamma gamma gamma…" (43)',
    );
  });

  test("asks for margin on word limits only", () => {
    const reason = limitsReason(
      exceededLimits({
        visibleWords: 156,
        maxBlockWords: 40,
        proseCodeSpans: 7,
        pathSpans: 1,
        contrastPhrases: 1,
        maxConditionWords: 0,
      }),
    );
    expect(reason).toContain("visible words 156 > 150, cut at least 6, aiming for 142");
    expect(reason).toContain("inline code spans 7 > 6, cut 1)");
  });
});
