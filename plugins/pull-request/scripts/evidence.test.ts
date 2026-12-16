import { describe, expect, test } from "bun:test";
import { hasEvidence, judgeEvidence } from "./evidence";
import type { EvidenceSources, EvidenceWaiver } from "./evidence";

const WITH = "Adds a flag.\n\n## Evidence\n\n```\n$ bun test\n 3 pass\n```";
const WITHOUT = "Adds a flag.";

describe("hasEvidence", () => {
  test.each<[string, string, boolean]>([
    ["fenced output under the heading", WITH, true],
    [
      "a manual check as a line",
      "Adds a flag.\n\n## Evidence\n\nThe live API stopped erroring.",
      true,
    ],
    [
      "a template's testing section",
      "## Description\n\nAdds a flag.\n\n## Testing\n\n- Ran it.",
      true,
    ],
    ["an emphasized heading", "Adds a flag.\n\n## **Evidence**\n\nRan it.", true],
    ["no heading", WITHOUT, false],
    ["a heading with nothing under it", "Adds a flag.\n\n## Evidence", false],
    ["a heading followed by another heading", "## Evidence\n\n## Deferred\n\n- More.", false],
    ["the word inside prose", "The evidence is in the logs.", false],
    ["a heading inside fenced code", "```\n## Evidence\nran\n```", false],
  ])("%s", (_name, body, expected) => {
    expect(hasEvidence(body)).toBe(expected);
  });
});

describe("judgeEvidence", () => {
  function sources(overrides: Partial<EvidenceSources>): EvidenceSources {
    return {
      creates: true,
      endorsed: () => Promise.resolve(false),
      currentBody: () => Promise.resolve(null),
      ...overrides,
    };
  }

  test.each<[string, string, Partial<EvidenceSources>, boolean, EvidenceWaiver | null]>([
    ["a create with evidence", WITH, {}, false, null],
    ["a create without it", WITHOUT, {}, true, null],
    ["a body Ben approved", WITHOUT, { endorsed: () => Promise.resolve(true) }, false, "endorsed"],
    ["an edit that sets no body", "", { creates: false }, false, "no-body"],
    ["an edit of a PR that never had it", WITHOUT, { creates: false }, false, "current-body"],
    [
      "an edit that drops the PR's evidence",
      WITHOUT,
      { creates: false, currentBody: () => Promise.resolve(WITH) },
      true,
      null,
    ],
    ["a draft for a new PR", WITHOUT, { creates: null }, true, null],
    [
      "a draft for a PR that never had it",
      WITHOUT,
      { creates: null, currentBody: () => Promise.resolve(WITHOUT) },
      false,
      "current-body",
    ],
  ])("%s", async (_name, body, overrides, missing, waiver) => {
    expect(await judgeEvidence(body, sources(overrides))).toEqual({ missing, waiver });
  });

  test("reads nothing for a body that has evidence", async () => {
    let reads = 0;
    const count = () => {
      reads++;
      return Promise.resolve(null);
    };
    await judgeEvidence(WITH, {
      creates: false,
      endorsed: () => Promise.resolve(false),
      currentBody: count,
    });
    expect(reads).toBe(0);
  });
});
