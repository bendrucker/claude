import { describe, expect, test } from "bun:test";
import {
  evidenceReason,
  evidenceSection,
  judgeEvidence,
  readSessionRecord,
  shapeFlaws,
  unprovenLines,
} from "./evidence";
import type { EvidenceFlawId, EvidenceSources, EvidenceWaiver } from "./evidence";

const WITH = "Adds a flag.\n\n## Evidence\n\n```\n$ bun test\n 3 pass\n```";
const WITHOUT = "Adds a flag.";

/** A transcript in which the session ran each command and saw its output. */
function transcript(...runs: [command: string, output: string][]): string {
  return runs
    .flatMap(([command, output], index) => [
      JSON.stringify({
        type: "assistant",
        message: {
          content: [
            {
              type: "tool_use",
              id: `t${index}`,
              name: "Bash",
              input: { command },
            },
          ],
        },
      }),
      JSON.stringify({
        type: "user",
        message: {
          content: [{ type: "tool_result", tool_use_id: `t${index}`, content: output }],
        },
      }),
    ])
    .join("\n");
}

const SESSION = transcript(
  [
    "cd repo && bun test src/flag.test.ts 2>&1 | tail -3",
    " 3 pass\n 0 fail\nRan 3 tests across 1 file.",
  ],
  ["curl -s localhost:3000/flags | jq .beta", "\u001b[32mtrue\u001b[0m"],
);

describe("evidenceSection", () => {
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
    expect(evidenceSection(body) !== null).toBe(expected);
  });
});

function flawIds(section: string): EvidenceFlawId[] {
  const parsed = evidenceSection(`Adds a flag.\n\n## Evidence\n\n${section}`);
  if (parsed === null) {
    throw new Error("no section");
  }
  return shapeFlaws(parsed).map((flaw) => flaw.id);
}

describe("shapeFlaws", () => {
  // What an agent writes when it owes evidence and has none.
  test.each<[string, string, EvidenceFlawId[]]>([
    ["all tests pass", "All tests pass.", ["claim"]],
    ["CI is green", "CI is green.", ["claim"]],
    ["the suite passed locally", "The unit test suite passed locally.", ["claim"]],
    ["verified locally", "Verified locally.", ["claim"]],
    ["tested manually", "Tested manually and it works as expected.", ["claim"]],
    ["no regressions", "No regressions.", ["claim"]],
    ["a ticked checklist", "- [x] Tests added\n- [x] Lint clean", ["no-substance"]],
    ["filler", "See diff.", ["no-substance"]],
    ["a command with no output", "```\n$ bun test\n```", ["bare-command"]],
    ["an empty gap", "Not verified: n/a", ["no-substance"]],
    ["a fenced diff", "```diff\n-  channel: ops\n+  channel: integrations\n```", ["diff-echo"]],
    [
      "an unlabeled diff",
      "```\ndiff --git a/alerts.yaml b/alerts.yaml\n@@ -3 +3 @@\n-  channel: ops\n+  channel: integrations\n```",
      ["diff-echo"],
    ],
    ["a claim beside a link", "All tests pass: [run](https://ci.example.com/runs/1)", ["claim"]],
  ])("refuses %s", (_name, section, expected) => {
    expect(flawIds(section)).toEqual(expected);
  });

  test.each<[string, string]>([
    ["fenced output", "```\n$ bun test\n 3 pass\n```"],
    [
      "an observation",
      "Opened the settings page with the flag off, and the beta banner no longer rendered.",
    ],
    [
      "a long manual line that names what it saw",
      "Verified manually against the live Sheets API: a 50k-row sync went from 14 minutes to 38 seconds.",
    ],
    ["an honest gap", "Not verified: the iOS build, since this machine has no simulator."],
    ["output beside a template checklist", "- [x] Tests added\n\n```\n 3 pass\n```"],
    [
      "one sentence of real-world evidence",
      "The alert's last fire was real: the CRM rejected the integration's login with invalid_client_id.",
    ],
    ["a screenshot", "![after](https://user-images.example.com/after.png)"],
    [
      "an uploaded recording",
      '<video src="https://user-images.example.com/after.mp4" controls></video>',
    ],
    [
      "before and after screenshots side by side",
      "| Before | After |\n| --- | --- |\n| ![](before.png) | ![](after.png) |",
    ],
    [
      "a table of measurements",
      "| Case | Base | Change |\n| --- | --- | --- |\n| p50 | 410 ms | 95 ms |",
    ],
    ["a link to a run", "[Eval run](https://ci.example.com/runs/1)"],
    [
      "lint findings",
      "```\n$ ruff check .\nsrc/a.py:3:1: F401 'os' imported but unused\nFound 1 error.\n```",
    ],
  ])("accepts %s", (_name, section) => {
    expect(flawIds(section)).toEqual([]);
  });
});

describe("unprovenLines", () => {
  const record = readSessionRecord(SESSION);
  function unproven(fence: string): string[] {
    const parsed = evidenceSection(`## Evidence\n\n\`\`\`\n${fence}\n\`\`\``);
    if (parsed === null || record === null) {
      throw new Error("no section or record");
    }
    return unprovenLines(parsed, record);
  }

  test("accepts output copied from the session, trimmed and stripped of color", () => {
    expect(
      unproven("$ bun test src/flag.test.ts\n 3 pass\n...\nRan 3 tests across 1 file."),
    ).toEqual([]);
    expect(unproven("$ curl -s localhost:3000/flags | jq .beta\ntrue")).toEqual([]);
  });

  test("accepts a line elided in the middle", () => {
    expect(unproven("Ran 3 tests ... 1 file.")).toEqual([]);
  });

  test("refuses output the session never printed", () => {
    expect(unproven("$ bun test src/flag.test.ts\n 42 pass\n 0 fail")).toEqual(["42 pass"]);
  });

  test("refuses a command the session never ran", () => {
    expect(unproven("$ bun run e2e\n 0 fail")).toEqual(["$ bun run e2e"]);
  });

  test("refuses output laundered through the PR body", () => {
    const laundered = readSessionRecord(
      `${SESSION}\n${transcript(["cat tmp/pr-body-x.md", "E2E: 12 of 12 flows pass"])}`,
    );
    const parsed = evidenceSection("## Evidence\n\n```\nE2E: 12 of 12 flows pass\n```");
    if (laundered === null || parsed === null) {
      throw new Error("no section or record");
    }
    expect(unprovenLines(parsed, laundered)).toEqual(["E2E: 12 of 12 flows pass"]);
  });

  test("reads no record from a transcript with no commands", () => {
    expect(readSessionRecord('{"type":"pr-link"}')).toBeNull();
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

  const CLAIM = "Adds a flag.\n\n## Evidence\n\nAll tests pass.";

  test.each<[string, string, Partial<EvidenceSources>, boolean, EvidenceWaiver | null]>([
    ["a create with evidence", WITH, {}, false, null],
    ["a create with no section", WITHOUT, {}, false, null],
    ["a create with a claim", CLAIM, {}, true, null],
    ["a claim Ben approved", CLAIM, { endorsed: () => Promise.resolve(true) }, false, "endorsed"],
    [
      "an edit that keeps the PR's own claim",
      CLAIM,
      { creates: false, currentBody: () => Promise.resolve(CLAIM) },
      false,
      "current-body",
    ],
    ["a draft for a new PR with a claim", CLAIM, { creates: null }, true, null],
  ])("%s", async (_name, body, overrides, flawed, waiver) => {
    const verdict = await judgeEvidence(body, sources(overrides));
    expect({
      flawed: verdict.flaws.length > 0,
      waiver: verdict.waiver,
    }).toEqual({ flawed, waiver });
  });

  const FAKE = "Adds a flag.\n\n## Evidence\n\n```\n$ bun test\n 42 pass\n```";

  test("refuses fenced output the transcript doesn't hold", async () => {
    const verdict = await judgeEvidence(
      FAKE,
      sources({ transcript: () => Promise.resolve(SESSION) }),
    );
    expect(verdict.flaws.map((flaw) => flaw.id)).toEqual(["unproven"]);
    expect(verdict.provenance).toBe("checked");
    expect(evidenceReason(verdict)).toContain('"42 pass"');
  });

  test("lets fenced output through when there is no transcript to check", async () => {
    const verdict = await judgeEvidence(FAKE, sources({}));
    expect(verdict).toMatchObject({ flaws: [], provenance: "skipped" });
  });

  test("lets an edit carry the PR's own section over unchanged", async () => {
    const verdict = await judgeEvidence(
      FAKE,
      sources({
        creates: false,
        currentBody: () => Promise.resolve(FAKE),
        transcript: () => Promise.resolve(SESSION),
      }),
    );
    expect(verdict).toMatchObject({ flaws: [], waiver: "current-body" });
  });

  test("lets Ben's approval waive a flawed section", async () => {
    const verdict = await judgeEvidence(
      "Adds a flag.\n\n## Evidence\n\nAll tests pass.",
      sources({ endorsed: () => Promise.resolve(true) }),
    );
    expect(verdict).toMatchObject({ flaws: [], waiver: "endorsed" });
  });

  test("reads nothing for a body with checkable evidence", async () => {
    let reads = 0;
    const count = () => {
      reads++;
      return Promise.resolve(null);
    };
    await judgeEvidence("Adds a flag.\n\n## Evidence\n\nThe live API stopped erroring.", {
      creates: false,
      endorsed: () => Promise.resolve(false),
      currentBody: count,
    });
    expect(reads).toBe(0);
  });
});
