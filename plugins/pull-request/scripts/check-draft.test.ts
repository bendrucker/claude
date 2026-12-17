import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { endorse } from "./endorsement";
import { checkDraft as checkHook } from "./check-draft";
import type { DraftInput, DraftWaivers } from "./check-draft";

const NO_WAIVERS: DraftWaivers = {
  endorsements: null,
  branchBody: () => Promise.resolve(null),
};

function checkDraft(input: DraftInput, events: string, waivers: DraftWaivers = NO_WAIVERS) {
  return checkHook(input, events, waivers);
}

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "check-draft-test-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const EVIDENCE = "\n\n## Evidence\n\n```\n$ bun test\n 3 pass\n```";
const OVER = `${"Adds words. ".repeat(80)}${EVIDENCE}`;

test.each<{ name: string; file: string; body: string; blocked: boolean }>([
  {
    name: "over-limit draft",
    file: "pr-body-topic.md",
    body: OVER,
    blocked: true,
  },
  {
    name: "draft under the limits",
    file: "pr-body-topic.md",
    body: `Adds a flag.${EVIDENCE}`,
    blocked: false,
  },
  { name: "other markdown file", file: "notes.md", body: OVER, blocked: false },
])("$name", async ({ file, body, blocked }) => {
  const path = join(dir, file);
  await Bun.write(path, body);
  const output = await checkDraft({ tool_input: { file_path: path } }, join(dir, "events"));
  expect(output?.decision === "block").toBe(blocked);
});

test("reports each exceeded limit with the cut it needs", async () => {
  const path = join(dir, "pr-body-topic.md");
  await Bun.write(path, OVER);
  const output = await checkDraft({ tool_input: { file_path: path } }, join(dir, "events"));
  expect(output?.reason?.replace(dir, "<dir>")).toMatchInlineSnapshot(
    `"The PR body draft in \`<dir>/pr-body-topic.md\` would be denied at create or edit. Cut it before anyone reviews it, unless Ben asked for the length: then send it to him in a \`review:human\` body review, since his approval lifts the limits for exactly the text he approved. The body is over its structure limits (visible words 161 > 150, cut at least 11, aiming for 142; longest paragraph or bullet words 160 > 40, cut at least 120, aiming for 38). Tables, fenced output, and \`<details>\` don't count. Make every cut in one rewrite."`,
  );
});

test("denies prose and list words that only exceed the limit together", async () => {
  const prose = Array.from({ length: 5 }, () => "word ".repeat(20).trim()).join("\n\n");
  const list = Array.from({ length: 8 }, () => `- ${"item ".repeat(10).trim()}`).join("\n");
  const path = join(dir, "pr-body-topic.md");
  await Bun.write(path, `${prose}\n\n${list}${EVIDENCE}`);
  const output = await checkDraft({ tool_input: { file_path: path } }, join(dir, "events"));
  expect(output?.decision).toBe("block");
  expect(output?.reason).toContain("visible words 181 > 150, cut at least 31, aiming for 142");
});

test("records the draft validation for the session", async () => {
  const path = join(dir, "pr-body-topic.md");
  const events = join(dir, "events");
  await Bun.write(path, OVER);
  await checkDraft({ session_id: "s-1", tool_input: { file_path: path } }, events);
  const record: unknown = JSON.parse(
    await Bun.file(join(events, "s-1", "pull-request.validate.jsonl")).text(),
  );
  expect(record).toMatchObject({
    attributes: {
      verb: "draft",
      rules: ["structure-limits"],
      proseWords: 161,
      visibleWords: 161,
    },
  });
});

test("passes a draft Ben approved in review", async () => {
  const path = join(dir, "pr-body-topic.md");
  await Bun.write(path, OVER);
  const endorsements = join(dir, "endorsed");
  await endorse(OVER, endorsements);
  const output = await checkDraft({ tool_input: { file_path: path } }, join(dir, "events"), {
    ...NO_WAIVERS,
    endorsements,
  });
  expect(output).toBeNull();
});

test("measures a draft against the body already on the branch's PR", async () => {
  const path = join(dir, "pr-body-topic.md");
  await Bun.write(path, `${OVER}\n\n<details>\n<summary>More</summary>\n\nHidden.\n\n</details>`);
  const seen: string[] = [];
  const output = await checkDraft({ tool_input: { file_path: path } }, join(dir, "events"), {
    ...NO_WAIVERS,
    branchBody: (cwd) => {
      seen.push(cwd);
      return Promise.resolve(OVER);
    },
  });
  expect(output).toBeNull();
  expect(seen).toEqual([dir]);
});

test.each<{ name: string; body: string; blocked: boolean }>([
  { name: "a draft with no section", body: "Adds a flag.", blocked: false },
  {
    name: "a one-sentence observation",
    body: "Adds a flag.\n\n## Evidence\n\nThe beta banner no longer renders with the flag off.",
    blocked: false,
  },
  {
    name: "a screenshot",
    body: "Fixes the clipped menu.\n\n## Evidence\n\n![after](tmp/after.png)",
    blocked: false,
  },
  {
    name: "a section asserting results",
    body: "Adds a flag.\n\n## Evidence\n\nTests pass and CI is green.",
    blocked: true,
  },
])("evidence: $name", async ({ body, blocked }) => {
  const path = join(dir, "pr-body-topic.md");
  await Bun.write(path, body);
  const output = await checkDraft({ tool_input: { file_path: path } }, join(dir, "events"));
  expect(output?.decision === "block").toBe(blocked);
});

test("records a flawed evidence section for the session", async () => {
  const path = join(dir, "pr-body-topic.md");
  const events = join(dir, "events");
  await Bun.write(path, "Adds a flag.\n\n## Evidence\n\nAll tests pass.");
  await checkDraft({ session_id: "s-2", tool_input: { file_path: path } }, events);
  const record: unknown = JSON.parse(
    await Bun.file(join(events, "s-2", "pull-request.validate.jsonl")).text(),
  );
  expect(record).toMatchObject({
    attributes: { rules: ["evidence"], evidence_waiver: null },
  });
});
