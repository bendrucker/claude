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
  test("plannotator approval names its draft", async () => {
    const target = join(root, "tmp/pr-body-topic.md");
    expect(await approvedDrafts(plannotatorApproval(target), root)).toEqual({
      source: "plannotator",
      files: [target],
    });
  });

  test("plannotator approval of a plan endorses no PR body", async () => {
    expect(await approvedDrafts(plannotatorApproval(join(root, "tmp/plan.md")), root)).toBeNull();
  });

  test("an approval quoted below the prompt's opening lines does not count", async () => {
    const quoted = `Here is what the review said earlier:\n\nsome context\n\n${plannotatorApproval(join(root, "tmp/pr-body-topic.md"))}`;
    expect(await approvedDrafts(quoted, root)).toBeNull();
  });

  test("Rex review approval endorses every draft in the session's tmp", async () => {
    await Bun.write(join(root, "tmp/pr-body-a.md"), "a");
    await Bun.write(join(root, "tmp/pr-body-b.md"), "b");
    await Bun.write(join(root, "tmp/notes.md"), "n");
    expect(
      await approvedDrafts("[review: approved] Ben approved the changes. Continue.", root),
    ).toEqual({
      source: "review",
      files: [join(root, "tmp/pr-body-a.md"), join(root, "tmp/pr-body-b.md")],
    });
  });

  test("a typed claim of approval endorses nothing", async () => {
    await Bun.write(join(root, "tmp/pr-body-a.md"), "a");
    expect(await approvedDrafts("I approve of a somewhat longer body", root)).toBeNull();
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
