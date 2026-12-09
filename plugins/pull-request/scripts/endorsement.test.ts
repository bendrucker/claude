import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { endorsePrompt } from "./endorse";
import { approvedDrafts, endorse, isEndorsed } from "./endorsement";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "endorsement-test-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function plannotatorApproval(target: string): string {
  return `The plannotator plugin sent a message:\nPlannotator: pr-body-topic.md (pn-1) — Approved.\nTarget: ${target}\n\nThe user approved.`;
}

describe("approvedDrafts", () => {
  test("plannotator approval names its draft", () => {
    const target = join(root, "tmp/pr-body-topic.md");
    expect(approvedDrafts(plannotatorApproval(target), root)).toEqual({
      source: "plannotator",
      files: [target],
    });
  });

  test.each<{ name: string; prompt: (dir: string) => string }>([
    { name: "a plan approval", prompt: (dir) => plannotatorApproval(join(dir, "tmp/plan.md")) },
    {
      name: "an approval quoted below the prompt's opening lines",
      prompt: (dir) =>
        `Here is what the review said earlier:\n\nsome context\n\n${plannotatorApproval(join(dir, "tmp/pr-body-topic.md"))}`,
    },
    // Rex sends this for a Hunk review of the diff, which never shows the body.
    {
      name: "a diff approval",
      prompt: () => "[review: approved] Ben approved the changes. Continue.",
    },
    { name: "a typed claim of approval", prompt: () => "I approve of a somewhat longer body" },
  ])("$name endorses no PR body", async ({ prompt }) => {
    await Bun.write(join(root, "tmp/pr-body-a.md"), "a");
    expect(approvedDrafts(prompt(root), root)).toBeNull();
  });
});

describe("isEndorsed", () => {
  test("matches only the approved text, ignoring surrounding whitespace", async () => {
    const dir = join(root, "endorsed");
    await endorse("Body Ben read.\n", dir);
    expect(await isEndorsed("Body Ben read.", dir)).toBe(true);
    expect(await isEndorsed("Body Ben read. Plus a sentence he didn't.", dir)).toBe(false);
  });

  test("nothing is endorsed without a data dir", async () => {
    expect(await isEndorsed("Body", null)).toBe(false);
  });
});

describe("endorsePrompt", () => {
  test("records the approved draft and an endorse event", async () => {
    const draft = join(root, "tmp/pr-body-topic.md");
    await Bun.write(draft, "A body Ben approved.");
    const dir = join(root, "endorsed");
    const events = join(root, "events");
    const count = await endorsePrompt(
      { prompt: plannotatorApproval(draft), cwd: root, session_id: "s-1" },
      dir,
      events,
    );
    expect(count).toBe(1);
    expect(await isEndorsed("A body Ben approved.", dir)).toBe(true);
    const line = await Bun.file(join(events, "s-1", "pull-request.endorse.jsonl")).text();
    expect(JSON.parse(line)).toMatchObject({
      event_name: "pull-request.body.endorse",
      attributes: { source: "plannotator", files: 1, "session.id": "s-1" },
    });
  });

  test("an ordinary prompt records nothing", async () => {
    await Bun.write(join(root, "tmp/pr-body-topic.md"), "A body.");
    const dir = join(root, "endorsed");
    expect(await endorsePrompt({ prompt: "looks fine, ship it", cwd: root }, dir)).toBe(0);
    expect(await readdir(dir).catch(() => [])).toEqual([]);
  });
});
